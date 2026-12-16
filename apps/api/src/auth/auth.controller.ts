import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Request, Response, CookieOptions } from 'express';
import { randomBytes } from 'node:crypto';
import { ErrorResponseDto } from '../common/dto/error-response.dto';
import { Principal } from '../common/security/principal.interface';
import {
  AllowPasswordChange,
  Authenticated,
  CurrentPrincipal,
  Public,
  SkipTenant,
} from '../common/security/security.decorators';
import { AppEnvironment } from '../config/environment';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto, TokenResponseDto } from './dto/login.dto';
import { PrincipalResponseDto } from './dto/principal-response.dto';
import { AuthService } from './services/auth.service';

@ApiTags('Authentication')
@Controller('auth')
@Authenticated()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService<AppEnvironment, true>,
  ) {}

  @Post('login')
  @Public()
  @UseGuards(ThrottlerGuard)
  @HttpCode(200)
  @ApiOkResponse({ type: TokenResponseDto })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TokenResponseDto> {
    const origin = request.header('origin');
    if (origin && origin !== this.config.get('WEB_ORIGIN', { infer: true })) {
      throw new ForbiddenException('Origin not allowed');
    }
    const token = await this.auth.login(dto);
    this.setCookies(response, token);
    return { token };
  }

  @Get('me')
  @ApiBearerAuth()
  @AllowPasswordChange()
  @SkipTenant()
  @ApiOkResponse({ type: PrincipalResponseDto })
  me(@CurrentPrincipal() principal: Principal): Principal {
    return principal;
  }

  @Post('change-password')
  @UseGuards(ThrottlerGuard)
  @HttpCode(200)
  @ApiBearerAuth()
  @AllowPasswordChange()
  @SkipTenant()
  @ApiOkResponse({ type: TokenResponseDto })
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @CurrentPrincipal() principal: Principal,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TokenResponseDto> {
    const token = await this.auth.changePassword(principal.userId, dto);
    this.setCookies(response, token);
    return { token };
  }

  @Post('logout')
  @HttpCode(204)
  @ApiBearerAuth()
  @AllowPasswordChange()
  @SkipTenant()
  async logout(
    @CurrentPrincipal() principal: Principal,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(principal.userId);
    response.clearCookie('feedesk_session', this.cookieOptions('/api', true));
    response.clearCookie('feedesk_csrf', this.cookieOptions('/', false));
  }

  private cookieOptions(path: string, httpOnly: boolean): CookieOptions {
    return {
      path,
      httpOnly,
      sameSite: 'strict',
      secure: this.config.get('NODE_ENV', { infer: true }) === 'production',
    };
  }

  private setCookies(response: Response, token: string): void {
    const maxAge = this.config.get('JWT_TTL_SECONDS', { infer: true }) * 1000;
    response.cookie('feedesk_session', token, {
      ...this.cookieOptions('/api', true),
      maxAge,
    });
    response.cookie('feedesk_csrf', randomBytes(32).toString('hex'), {
      ...this.cookieOptions('/', false),
      maxAge,
    });
  }
}
