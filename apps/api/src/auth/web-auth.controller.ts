
import {
  Body,
  Controller,
  ForbiddenException,
  InternalServerErrorException,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import { Request, Response } from "express";

import { AuthService } from "./auth.service";
import { RegisterDto } from "./dto/register.dto";
import { LoginDto } from "./dto/login.dto";

type SameSiteOption = "strict" | "lax" | "none";

@Controller("auth/web")
export class WebAuthController {
  private readonly legacyCookiePath = "/api/v1/auth/web";

  constructor(private readonly authService: AuthService) {}

  private cookieName(): string {
    return process.env.WEB_REFRESH_COOKIE_NAME ?? "cc_refresh";
  }

  private cookieBaseOptions() {
    const sameSiteValue = (
      process.env.WEB_REFRESH_COOKIE_SAME_SITE ?? "strict"
    ).toLowerCase();

    if (!["strict", "lax", "none"].includes(sameSiteValue)) {
      throw new InternalServerErrorException(
        "Invalid refresh cookie SameSite configuration",
      );
    }

    const secure = process.env.WEB_REFRESH_COOKIE_SECURE === "true";

    if (sameSiteValue === "none" && !secure) {
      throw new InternalServerErrorException(
        "SameSite=None requires Secure cookies",
      );
    }

    return {
      httpOnly: true,
      secure,
      sameSite: sameSiteValue as SameSiteOption,
      path: "/",
    };
  }

  private refreshCookieMaxAge(): number {
    const days = Number(process.env.JWT_REFRESH_TTL_DAYS ?? 30);

    if (!Number.isFinite(days) || days <= 0) {
      throw new InternalServerErrorException(
        "Invalid refresh token lifetime configuration",
      );
    }

    return days * 24 * 60 * 60 * 1000;
  }

  /**
   * Sets the canonical refresh cookie.
   * The cookie is scoped to the application root.
   */
  private setRefreshCookie(response: Response, token: string): void {
    response.cookie(this.cookieName(), token, {
      ...this.cookieBaseOptions(),
      maxAge: this.refreshCookieMaxAge(),
    });
  }

  /**
   * Clears the canonical root-path refresh cookie.
   */
  private clearRefreshCookie(response: Response): void {
    response.clearCookie(this.cookieName(), this.cookieBaseOptions());
  }

  /**
   * Removes the legacy refresh cookie created with the old API-specific path.
   * Cookie removal must use the same path as the original cookie.
   */
  private clearLegacyRefreshCookie(response: Response): void {
    const options = this.cookieBaseOptions();

    response.clearCookie(this.cookieName(), {
      httpOnly: options.httpOnly,
      secure: options.secure,
      sameSite: options.sameSite,
      path: this.legacyCookiePath,
    });
  }

  /**
   * Clears both known cookie paths.
   */
  private clearAllRefreshCookies(response: Response): void {
    this.clearRefreshCookie(response);
    this.clearLegacyRefreshCookie(response);
  }

  private assertTrustedOrigin(request: Request): void {
    const origin = request.headers.origin;
    const configuredOrigin =
      process.env.WEB_ORIGIN ?? "http://localhost:3000";

    let expectedOrigin: string;

    try {
      expectedOrigin = new URL(configuredOrigin).origin;
    } catch {
      throw new InternalServerErrorException(
        "Invalid WEB_ORIGIN configuration",
      );
    }

    if (!origin || origin !== expectedOrigin) {
      throw new ForbiddenException("Untrusted request origin");
    }
  }

  @Post("register")
  async register(
    @Body() dto: RegisterDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertTrustedOrigin(request);

    const session = await this.authService.register(dto);
    const { refreshToken, ...publicSession } = session;

    this.clearLegacyRefreshCookie(response);
    this.setRefreshCookie(response, refreshToken);

    return publicSession;
  }

  @Post("login")
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertTrustedOrigin(request);

    const session = await this.authService.login(dto);
    const { refreshToken, ...publicSession } = session;

    this.clearLegacyRefreshCookie(response);
    this.setRefreshCookie(response, refreshToken);

    return publicSession;
  }

  @Post("refresh")
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertTrustedOrigin(request);

    const refreshToken = request.cookies?.[this.cookieName()];

    if (!refreshToken || typeof refreshToken !== "string") {
      throw new UnauthorizedException("Refresh cookie is missing");
    }

    try {
      const session = await this.authService.refresh(refreshToken);
      const {
        refreshToken: nextRefreshToken,
        ...publicSession
      } = session;

      this.clearLegacyRefreshCookie(response);
      this.setRefreshCookie(response, nextRefreshToken);

      return publicSession;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        this.clearAllRefreshCookies(response);
      }

      throw error;
    }
  }

  @Post("logout")
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertTrustedOrigin(request);

    const refreshToken = request.cookies?.[this.cookieName()];

    if (typeof refreshToken === "string" && refreshToken.length > 0) {
      await this.authService.logout(refreshToken);
    }

    this.clearAllRefreshCookies(response);

    return { message: "Logged out successfully" };
  }
}
