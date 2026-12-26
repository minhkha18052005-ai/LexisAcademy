import {
  createHmac,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EnrollmentStatus,
  NotificationSource,
  NotificationType,
  PaymentStatus,
  UserRole,
} from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { requireTuitionAmount } from './tuition-amount';
import type { VnpayBankCode } from './dto/create-vnpay-payment.dto';

type VnpayQuery = Record<string, unknown>;
type VnpayParams = Record<string, string>;

const SANDBOX_ENDPOINTS: Record<string, { paymentUrl: string; queryUrl: string }> = {
  'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html': {
    paymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
    queryUrl: 'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction',
  },
  'https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html': {
    paymentUrl: 'https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html',
    queryUrl: 'https://sandbox.vnpaytest.vn/merchant_webapi/api/transaction',
  },
};
const VNPAY_IPN_PATH = '/api/payments/vnpay/ipn';
const VNPAY_RETURN_PATH = '/api/payments/vnpay/return';
const PAYMENT_EXPIRY_MS = 15 * 60 * 1000;
const QUERY_TIMEOUT_MS = 10_000;

@Injectable()
export class VnpayService {
  private readonly logger = new Logger(VnpayService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
  ) {}

  isAvailable() {
    return this.config.get<string>('VNPAY_ENABLED') === 'true' &&
      this.config.get<string>('NODE_ENV') !== 'production' &&
      this.isReadyForSandbox();
  }

  async createPaymentUrl(
    payerId: string,
    enrollmentId: string,
    ipAddress?: string,
    bankCode?: VnpayBankCode,
  ) {
    const configuration = this.requireSandboxConfiguration();

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const payment = await this.prisma.$transaction(
          async (transaction) => {
            const enrollment = await transaction.enrollment.findFirst({
              where: {
                id: enrollmentId,
                OR: [
                  { studentId: payerId },
                  {
                    student: {
                      is: {
                        studentParentLinks: { some: { parentId: payerId } },
                      },
                    },
                  },
                ],
              },
              include: {
                tuitionAdjustments: { select: { amount: true } },
              },
            });

            if (!enrollment) {
              throw new NotFoundException('Không tìm thấy đăng ký của học viên');
            }
            if (enrollment.status !== EnrollmentStatus.CONFIRMED) {
              throw new BadRequestException(
                'Chỉ đăng ký đã được trung tâm xác nhận mới có thể thanh toán',
              );
            }

            await transaction.$queryRaw(
              Prisma.sql`SELECT "id" FROM "Enrollment" WHERE "id" = ${enrollment.id} FOR UPDATE`,
            );

            const tuitionDue = requireTuitionAmount(enrollment);
            const paidAggregate = await transaction.payment.aggregate({
              where: {
                enrollmentId: enrollment.id,
                status: PaymentStatus.SUCCESS,
              },
              _sum: { amount: true },
            });
            const paidTotal = new Prisma.Decimal(
              paidAggregate._sum.amount?.toString() ?? '0',
            );
            const remainingAmount = tuitionDue.minus(paidTotal);
            if (remainingAmount.lte(0)) {
              throw new ConflictException('Đăng ký này đã được thanh toán');
            }

            const existingPayment = await transaction.payment.findFirst({
              where: {
                enrollmentId: enrollment.id,
                status: { in: [PaymentStatus.PENDING, PaymentStatus.SUCCESS] },
              },
              orderBy: { createdAt: 'desc' },
            });
            if (existingPayment?.status === PaymentStatus.SUCCESS) {
              throw new ConflictException('Đăng ký này đã được thanh toán');
            }
            if (existingPayment?.provider === 'VNPAY') {
              const elapsedMs = Date.now() - existingPayment.createdAt.getTime();
              if (elapsedMs < PAYMENT_EXPIRY_MS) {
                const waitMinutes = Math.max(
                  1,
                  Math.ceil((PAYMENT_EXPIRY_MS - elapsedMs) / 60_000),
                );
                throw new ConflictException(
                  `Giao dịch VNPAY trước đó đang chờ xác nhận. Bạn có thể thanh toán lại sau ${waitMinutes} phút.`,
                );
              }
              const expiredCancel = await transaction.payment.updateMany({
                where: {
                  id: existingPayment.id,
                  status: PaymentStatus.PENDING,
                  provider: 'VNPAY',
                },
                data: { status: PaymentStatus.CANCELLED },
              });
              if (expiredCancel.count !== 1) {
                throw new ConflictException(
                  'Phiếu học phí vừa được xử lý đồng thời. Vui lòng tải lại trang.',
                );
              }
            } else if (existingPayment && existingPayment.status === PaymentStatus.PENDING) {
              const cancelled = await transaction.payment.updateMany({
                where: {
                  id: existingPayment.id,
                  status: PaymentStatus.PENDING,
                  provider: { not: 'VNPAY' },
                },
                data: { status: PaymentStatus.CANCELLED },
              });
              if (cancelled.count !== 1) {
                throw new ConflictException(
                  'Phiếu học phí vừa được xử lý đồng thời. Vui lòng tải lại trang.',
                );
              }
            }

            return transaction.payment.create({
              data: {
                enrollmentId: enrollment.id,
                amount: remainingAmount,
                provider: 'VNPAY',
              },
            });
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );

        const createdAt = payment.createdAt;
        const params: VnpayParams = {
          vnp_Version: '2.1.0',
          vnp_Command: 'pay',
          vnp_TmnCode: configuration.tmnCode,
          vnp_Amount: this.amountInVnpayUnits(payment.amount.toString()),
          vnp_CreateDate: this.formatVnpayDate(createdAt),
          vnp_CurrCode: 'VND',
          vnp_IpAddr: this.normalizeIp(ipAddress),
          vnp_Locale: 'vn',
          vnp_OrderInfo: `Thanh toan hoc phi ${payment.id}`,
          vnp_OrderType: 'other',
          vnp_ReturnUrl: configuration.returnUrl.toString(),
          vnp_TxnRef: payment.id,
          vnp_ExpireDate: this.formatVnpayDate(
            new Date(createdAt.getTime() + PAYMENT_EXPIRY_MS),
          ),
          ...(bankCode ? { vnp_BankCode: bankCode } : {}),
        };
        const signature = this.signQuery(params, configuration.hashSecret);
        const paymentUrl = new URL(configuration.paymentUrl);
        paymentUrl.search = `${this.canonicalQuery(params)}&vnp_SecureHash=${signature}`;
        return { paymentId: payment.id, paymentUrl: paymentUrl.toString() };
      } catch (error) {
        if (!this.hasPrismaCode(error, 'P2034')) throw error;
        if (attempt === 3) {
          throw new ConflictException(
            'Phiếu học phí vừa có thay đổi đồng thời. Vui lòng tải lại và thử lại.',
          );
        }
      }
    }

    throw new ConflictException('Không thể tạo giao dịch VNPAY. Vui lòng thử lại.');
  }

  async handleIpn(query: VnpayQuery) {
    const params = this.readVnpayParams(query);
    if (!this.hasValidQuerySignature(params)) {
      return this.ipnResponse('97', 'Invalid signature');
    }
    if (params.vnp_TmnCode !== this.requiredConfig('VNPAY_TMN_CODE')) {
      return this.ipnResponse('97', 'Invalid signature');
    }

    const paymentId = params.vnp_TxnRef;
    if (!paymentId) return this.ipnResponse('01', 'Order not found');
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || payment.provider !== 'VNPAY') {
      return this.ipnResponse('01', 'Order not found');
    }
    if (
      payment.currency !== 'VND' ||
      params.vnp_CurrCode !== 'VND' ||
      this.parseVnpayAmount(params.vnp_Amount) !==
        this.amountInVnpayUnits(payment.amount.toString())
    ) {
      return this.ipnResponse('04', 'Invalid amount');
    }
    if (
      !/^\d{2}$/.test(params.vnp_ResponseCode ?? '') ||
      !/^\d{2}$/.test(params.vnp_TransactionStatus ?? '')
    ) {
      return this.ipnResponse('99', 'Invalid transaction status');
    }

    const succeeded =
      params.vnp_ResponseCode === '00' && params.vnp_TransactionStatus === '00';
    const transactionId = this.normalizeProviderTransactionId(
      params.vnp_TransactionNo,
    );
    if (succeeded && !transactionId) {
      return this.ipnResponse('99', 'Invalid transaction number');
    }

    // TransactionStatus 01/04/05/06/07 and unknown values are not safe
    // retry signals. Acknowledge a valid callback but keep the obligation open
    // for QueryDR/manual reconciliation. Only status 02 is a final failure.
    if (!succeeded && params.vnp_TransactionStatus !== '02') {
      return this.ipnResponse('00', 'Confirm Success');
    }
    if (!succeeded && params.vnp_ResponseCode === '00') {
      return this.ipnResponse('00', 'Confirm Success');
    }
    const targetStatus = succeeded ? PaymentStatus.SUCCESS : PaymentStatus.FAILED;

    try {
      const finalization = await this.finalizeVnpayPayment(
        payment.id,
        targetStatus,
        transactionId,
      );
      if (!finalization.applied) {
        return this.ipnResponse('02', 'Order already confirmed');
      }
      return this.ipnResponse('00', 'Confirm Success');
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2002')) {
        return this.ipnResponse('04', 'Transaction already linked to another order');
      }
      throw error;
    }
  }

  verifyReturn(query: VnpayQuery): string | null {
    const params = this.readVnpayParams(query);
    if (
      !this.hasValidQuerySignature(params) ||
      params.vnp_TmnCode !== this.config.get<string>('VNPAY_TMN_CODE') ||
      !params.vnp_TxnRef
    ) {
      return null;
    }

    // Return URL is browser navigation only. The signed transaction reference is
    // used to let the authenticated UI look up the server-side payment record.
    return params.vnp_TxnRef;
  }

  getFrontendReturnUrl(paymentId: string | null) {
    const baseUrl = new URL(this.requiredConfig('FRONTEND_BASE_URL'));
    const returnUrl = new URL('/', baseUrl);
    if (paymentId) returnUrl.searchParams.set('vnpayPaymentId', paymentId);
    returnUrl.hash = 'student-payments';
    return returnUrl.toString();
  }

  async reconcilePayment(payerId: string, paymentId: string) {
    const configuration = this.requireSandboxConfiguration();
    const payment = await this.prisma.payment.findFirst({
      where: {
        id: paymentId,
        provider: 'VNPAY',
        enrollment: {
          is: {
            OR: [
              { studentId: payerId },
              {
                student: {
                  is: {
                    studentParentLinks: { some: { parentId: payerId } },
                  },
                },
              },
            ],
          },
        },
      },
    });
    if (!payment) throw new NotFoundException('Không tìm thấy giao dịch của học viên');
    if (payment.status !== PaymentStatus.PENDING) return payment;
    if (payment.currency !== 'VND') {
      throw new ConflictException('Chỉ có thể đối soát giao dịch học phí bằng VND.');
    }
    if (Date.now() - payment.createdAt.getTime() < PAYMENT_EXPIRY_MS) {
      throw new ConflictException(
        'Giao dịch vẫn trong thời gian thanh toán. Hãy thử kiểm tra lại sau 15 phút.',
      );
    }

    const queryRequest = this.buildQueryDrRequest(
      payment,
      configuration.tmnCode,
      configuration.hashSecret,
    );
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), QUERY_TIMEOUT_MS);
    let response: Response;
    let responseBody: unknown;
    try {
      response = await fetch(configuration.queryUrl, {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(queryRequest),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('Sandbox query failed');
      responseBody = await response.json().catch(() => null) as unknown;
    } catch {
      throw new ServiceUnavailableException(
        'Chưa thể đối soát với VNPAY Sandbox. Giao dịch vẫn được giữ ở trạng thái chờ.',
      );
    } finally {
      clearTimeout(timeout);
    }
    if (!responseBody || typeof responseBody !== 'object' || Array.isArray(responseBody)) {
      throw new ServiceUnavailableException(
        'Phản hồi đối soát VNPAY không hợp lệ. Giao dịch vẫn được giữ ở trạng thái chờ.',
      );
    }
    const result = this.readVnpayParams(responseBody as VnpayQuery);
    // VNPAY Sandbox returns ResponseCode 91 ("Transaction not found") or 99
    // ("Unexpected error") without full signed fields when the user abandoned
    // checkout without submitting. Since the 15-minute expiry already passed,
    // finalize as FAILED so the learner/parent can retry payment cleanly.
    if (result.vnp_ResponseCode === '91' || result.vnp_ResponseCode === '99') {
      return (await this.finalizeVnpayPayment(
        payment.id,
        PaymentStatus.FAILED,
        null,
      )).payment;
    }
    if (
      result.vnp_Command !== 'querydr' ||
      result.vnp_TmnCode !== configuration.tmnCode ||
      result.vnp_TxnRef !== payment.id ||
      !this.hasValidQueryDrResponseSignature(result, configuration.hashSecret)
    ) {
      throw new ServiceUnavailableException(
        'Chữ ký hoặc thông tin đối soát VNPAY không hợp lệ. Giao dịch vẫn được giữ ở trạng thái chờ.',
      );
    }

    if (result.vnp_ResponseCode !== '00') {
      // In particular, a query timeout/not-found response must never cancel an
      // attempt: VNPAY may still have a late bank/IPN result.
      return this.prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    }
    if (
      result.vnp_Amount !== this.amountInVnpayUnits(payment.amount.toString()) ||
      result.vnp_TransactionType !== '01'
    ) {
      throw new ServiceUnavailableException(
        'Số tiền hoặc loại giao dịch đối soát không khớp. Giao dịch vẫn được giữ ở trạng thái chờ.',
      );
    }

    if (result.vnp_TransactionStatus === '00') {
      const providerTransactionId = this.normalizeProviderTransactionId(
        result.vnp_TransactionNo,
      );
      if (!providerTransactionId) {
        throw new ServiceUnavailableException(
          'VNPAY chưa trả mã giao dịch hợp lệ. Giao dịch vẫn được giữ ở trạng thái chờ.',
        );
      }
      return (await this.finalizeVnpayPayment(
        payment.id,
        PaymentStatus.SUCCESS,
        providerTransactionId,
      )).payment;
    }
    if (result.vnp_TransactionStatus === '02') {
      return (await this.finalizeVnpayPayment(
        payment.id,
        PaymentStatus.FAILED,
        this.normalizeProviderTransactionId(result.vnp_TransactionNo),
      )).payment;
    }

    // Pending, reversed, suspicious, and unknown states remain unresolved.
    // Staff must verify them with VNPAY before another payment is allowed.
    this.logger.warn(`VNPAY reconciliation remains unresolved for payment ${payment.id}`);
    return this.prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
  }

  private async finalizeVnpayPayment(
    paymentId: string,
    status: 'SUCCESS' | 'FAILED',
    providerTransactionId: string | null,
  ) {
    const update = await this.prisma.payment.updateMany({
      where: { id: paymentId, provider: 'VNPAY', status: PaymentStatus.PENDING },
      data: {
        status,
        paidAt: status === PaymentStatus.SUCCESS ? new Date() : null,
        ...(providerTransactionId && { providerTransactionId }),
      },
    });
    const payment = await this.prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
      include: {
        enrollment: {
          select: {
            studentId: true,
            trainingClass: { select: { code: true } },
          },
        },
      },
    });
    const alreadyApplied =
      payment.provider === 'VNPAY' &&
      payment.status === status &&
      (!providerTransactionId || payment.providerTransactionId === providerTransactionId);
    const applied = update.count === 1 || alreadyApplied;

    if (update.count === 1 && status === PaymentStatus.SUCCESS) {
      await this.notifications.notifyStudentAndParents(payment.enrollment.studentId, {
        type: NotificationType.PAYMENT_RECORDED,
        sourceType: NotificationSource.PAYMENT,
        sourceId: payment.id,
        dedupeKey: `payment:${payment.id}:vnpay-paid`,
        title: 'Thanh toán học phí thành công',
        message: `VNPAY đã xác nhận thanh toán học phí lớp ${payment.enrollment.trainingClass.code}.`,
        hrefByRole: {
          [UserRole.STUDENT]: '#student-payments',
          [UserRole.PARENT]: '#parent-payments',
        },
      });
    }

    return { applied, payment };
  }

  private buildQueryDrRequest(
    payment: { id: string; createdAt: Date },
    tmnCode: string,
    hashSecret: string,
  ) {
    const requestId = randomUUID().replaceAll('-', '');
    const fields = {
      vnp_RequestId: requestId,
      vnp_Version: '2.1.0',
      vnp_Command: 'querydr',
      vnp_TmnCode: tmnCode,
      vnp_TxnRef: payment.id,
      vnp_TransactionDate: this.formatVnpayDate(payment.createdAt),
      vnp_CreateDate: this.formatVnpayDate(new Date()),
      vnp_IpAddr: this.normalizeIp(
        this.config.get<string>('VNPAY_SERVER_IP') ?? '127.0.0.1',
      ),
      vnp_OrderInfo: `Thanh toan hoc phi ${payment.id}`,
    };
    const signingText = [
      fields.vnp_RequestId,
      fields.vnp_Version,
      fields.vnp_Command,
      fields.vnp_TmnCode,
      fields.vnp_TxnRef,
      fields.vnp_TransactionDate,
      fields.vnp_CreateDate,
      fields.vnp_IpAddr,
      fields.vnp_OrderInfo,
    ].join('|');
    return {
      ...fields,
      vnp_SecureHash: createHmac('sha512', hashSecret)
        .update(signingText, 'utf8')
        .digest('hex'),
    };
  }

  private hasValidQueryDrResponseSignature(params: VnpayParams, secret: string) {
    if (!params.vnp_SecureHash || !/^[a-f\d]{128}$/i.test(params.vnp_SecureHash)) {
      return false;
    }
    const signedFields = [
      'vnp_ResponseId',
      'vnp_Command',
      'vnp_ResponseCode',
      'vnp_Message',
      'vnp_TmnCode',
      'vnp_TxnRef',
      'vnp_Amount',
      'vnp_BankCode',
      'vnp_PayDate',
      'vnp_TransactionNo',
      'vnp_TransactionType',
      'vnp_TransactionStatus',
      'vnp_OrderInfo',
      'vnp_PromotionCode',
      'vnp_PromotionAmount',
    ];
    const signingText = signedFields.map((field) => params[field] ?? '').join('|');
    const expected = createHmac('sha512', secret).update(signingText, 'utf8').digest();
    const received = Buffer.from(params.vnp_SecureHash, 'hex');
    return received.length === expected.length && timingSafeEqual(received, expected);
  }

  private hasValidQuerySignature(params: VnpayParams) {
    const received = params.vnp_SecureHash;
    if (!received || !/^[a-f\d]{128}$/i.test(received)) return false;
    const signedParams = { ...params };
    delete signedParams.vnp_SecureHash;
    delete signedParams.vnp_SecureHashType;
    const expected = createHmac('sha512', this.requiredConfig('VNPAY_HASH_SECRET'))
      .update(this.canonicalQuery(signedParams), 'utf8')
      .digest();
    const receivedBuffer = Buffer.from(received, 'hex');
    return receivedBuffer.length === expected.length && timingSafeEqual(receivedBuffer, expected);
  }

  private readVnpayParams(query: VnpayQuery): VnpayParams {
    const params: VnpayParams = {};
    for (const [key, value] of Object.entries(query)) {
      if (!key.startsWith('vnp_')) continue;
      if (typeof value !== 'string') return {};
      params[key] = value;
    }
    return params;
  }

  private signQuery(params: VnpayParams, secret: string) {
    return createHmac('sha512', secret)
      .update(this.canonicalQuery(params), 'utf8')
      .digest('hex');
  }

  private canonicalQuery(params: VnpayParams) {
    return Object.keys(params)
      .filter((key) => params[key] !== '' && params[key] !== undefined)
      .sort()
      .map((key) => `${this.urlEncode(key)}=${this.urlEncode(params[key])}`)
      .join('&');
  }

  private urlEncode(value: string) {
    return encodeURIComponent(value)
      .replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
      .replace(/%20/g, '+');
  }

  private amountInVnpayUnits(amount: string) {
    if (!/^\d+$/.test(amount) || BigInt(amount) <= 0n) {
      throw new BadRequestException('Số tiền học phí không hợp lệ');
    }
    return (BigInt(amount) * 100n).toString();
  }

  private parseVnpayAmount(amount: string | undefined) {
    if (!amount || !/^\d+$/.test(amount)) return null;
    return BigInt(amount).toString();
  }

  private normalizeProviderTransactionId(value: string | undefined) {
    return value && /^[0-9]{1,50}$/.test(value) ? value : null;
  }

  private formatVnpayDate(date: Date) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
    return `${part('year')}${part('month')}${part('day')}${part('hour')}${part('minute')}${part('second')}`;
  }

  private normalizeIp(ipAddress?: string) {
    if (!ipAddress) return '127.0.0.1';
    const firstIp = ipAddress.split(',')[0].trim();
    return firstIp.startsWith('::ffff:') ? firstIp.slice(7) : firstIp;
  }

  private resolveSandboxEndpoint() {
    const paymentUrl = this.safeUrl(this.config.get<string>('VNPAY_PAYMENT_URL'));
    return paymentUrl ? SANDBOX_ENDPOINTS[paymentUrl.toString()] ?? null : null;
  }

  private isReadyForSandbox() {
    if (!this.config.get<string>('VNPAY_TMN_CODE') ||
        !this.config.get<string>('VNPAY_HASH_SECRET')) return false;
    const sandboxEndpoint = this.resolveSandboxEndpoint();
    const returnUrl = this.safeUrl(this.config.get<string>('VNPAY_RETURN_URL'));
    const ipnUrl = this.safeUrl(this.config.get<string>('VNPAY_IPN_URL'));
    const frontendUrl = this.safeUrl(this.config.get<string>('FRONTEND_BASE_URL'));
    return Boolean(sandboxEndpoint) &&
      this.isPublicHttpsEndpoint(returnUrl, VNPAY_RETURN_PATH) &&
      this.isPublicHttpsEndpoint(ipnUrl, VNPAY_IPN_PATH) &&
      this.isAllowedFrontendOrigin(frontendUrl);
  }

  private requireSandboxConfiguration() {
    const sandboxEndpoint = this.resolveSandboxEndpoint();
    if (!this.isAvailable() || !sandboxEndpoint) {
      throw new ServiceUnavailableException(
        'VNPAY Sandbox chưa được bật hoặc cấu hình chưa đầy đủ. Giao dịch ngoại tuyến vẫn khả dụng.',
      );
    }
    return {
      tmnCode: this.requiredConfig('VNPAY_TMN_CODE'),
      hashSecret: this.requiredConfig('VNPAY_HASH_SECRET'),
      returnUrl: new URL(this.requiredConfig('VNPAY_RETURN_URL')),
      paymentUrl: sandboxEndpoint.paymentUrl,
      queryUrl: sandboxEndpoint.queryUrl,
    };
  }

  private safeUrl(value?: string) {
    if (!value) return null;
    try {
      const url = new URL(value);
      if (url.username || url.password) return null;
      return url;
    } catch {
      return null;
    }
  }

  private isPublicHttpsEndpoint(url: URL | null, path: string) {
    return Boolean(
      url &&
      url.protocol === 'https:' &&
      url.pathname.endsWith(path) &&
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
      !url.search &&
      !url.hash,
    );
  }

  private isAllowedFrontendOrigin(url: URL | null) {
    if (!url || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) {
      return false;
    }
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    return url.protocol === 'https:' || (url.protocol === 'http:' && loopback);
  }

  private requiredConfig(key: string) {
    const value = this.config.get<string>(key);
    if (!value) {
      throw new BadRequestException(`Thiếu cấu hình ${key} trong backend/.env`);
    }
    return value;
  }

  private hasPrismaCode(error: unknown, code: string) {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
  }

  private ipnResponse(RspCode: string, Message: string) {
    return { RspCode, Message };
  }
}
