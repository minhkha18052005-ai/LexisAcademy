import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type VietqrTemplate = 'compact2' | 'compact' | 'qr_only' | 'print';

export type VietqrPublicConfig =
  | { enabled: false }
  | {
      enabled: true;
      bankBin: string;
      bankName: string;
      accountNumber: string;
      accountName: string;
      template: VietqrTemplate;
    };

const VALID_TEMPLATES = new Set<VietqrTemplate>([
  'compact2',
  'compact',
  'qr_only',
  'print',
]);

@Injectable()
export class VietqrService {
  constructor(private readonly config: ConfigService) {}

  getPublicConfig(): VietqrPublicConfig {
    const enabledRaw = this.config.get<string>('VIETQR_ENABLED')?.trim().toLowerCase();
    if (enabledRaw !== 'true') {
      return { enabled: false };
    }

    const bankBin = this.config.get<string>('VIETQR_BANK_BIN')?.trim() ?? '';
    const bankName = this.config.get<string>('VIETQR_BANK_NAME')?.trim() ?? '';
    const accountNumber =
      this.config.get<string>('VIETQR_ACCOUNT_NUMBER')?.trim() ?? '';
    const accountName =
      this.config.get<string>('VIETQR_ACCOUNT_NAME')?.trim() ?? '';
    const templateRaw =
      this.config.get<string>('VIETQR_TEMPLATE')?.trim() ?? 'compact2';

    if (
      !/^[A-Za-z0-9]{2,16}$/.test(bankBin) ||
      bankName.length < 2 ||
      !/^[0-9]{4,25}$/.test(accountNumber) ||
      accountName.length < 2
    ) {
      return { enabled: false };
    }

    const template: VietqrTemplate = VALID_TEMPLATES.has(
      templateRaw as VietqrTemplate,
    )
      ? (templateRaw as VietqrTemplate)
      : 'compact2';

    return {
      enabled: true,
      bankBin,
      bankName,
      accountNumber,
      accountName,
      template,
    };
  }
}
