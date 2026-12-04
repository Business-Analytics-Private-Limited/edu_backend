/**
 * Login: routes, token signing (JwtModule) and "who is calling" for the gateway (CallerService).
 */
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtSignOptions } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CallerController } from './caller.controller';
import { CallerService } from './caller.service';
import { TwoFactorController } from './two-factor.controller';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        // e.g. "8h" or "30m" (from .env)
        signOptions: {
          expiresIn: config.get('JWT_EXPIRES_IN', '8h') as JwtSignOptions['expiresIn'],
        },
      }),
    }),
  ],
  controllers: [AuthController, TwoFactorController, CallerController],
  providers: [AuthService, CallerService],
})
export class AuthModule {}
