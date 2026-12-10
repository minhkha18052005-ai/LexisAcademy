import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class VnpayEnabledGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(_context: ExecutionContext): boolean {
    if (
      this.config.get<string>('VNPAY_ENABLED') !== 'true' ||
      this.config.get<string>('NODE_ENV') === 'production'
    ) {
      throw new NotFoundException('VNPAY integration is currently disabled');
    }

    return true;
  }
}
