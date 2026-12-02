import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { EnvService } from '../env/env.service';

@Injectable()
export class EmailService {
  constructor(private readonly env: EnvService) {}

  async sendPasswordResetEmail(email: string, token: string) {
    const host = this.env.get('SMTP_HOST');
    const portValue = this.env.get('SMTP_PORT');
    const user = this.env.get('SMTP_USER');
    const pass = this.env.get('SMTP_PASSWORD');
    const from = this.env.get('SMTP_FROM');
    const frontendUrl = this.env.get('FRONTEND_URL');

    if (!host || !portValue || !user || !pass || !from || !frontendUrl) {
      throw new ServiceUnavailableException('Password reset email is not configured');
    }

    const port = Number(portValue);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new ServiceUnavailableException('SMTP_PORT must be a valid port number');
    }

    let resetUrl: URL;
    try {
      resetUrl = new URL('/reset-password', frontendUrl);
    } catch {
      throw new ServiceUnavailableException('FRONTEND_URL must be a valid URL');
    }
    if (resetUrl.protocol !== 'http:' && resetUrl.protocol !== 'https:') {
      throw new ServiceUnavailableException('FRONTEND_URL must use HTTP or HTTPS');
    }
    resetUrl.searchParams.set('token', token);

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: this.env.getBoolean('SMTP_SECURE', port === 465),
      auth: { user, pass },
    });

    await transporter.sendMail({
      from,
      to: email,
      subject: 'Reset your password',
      text: `Use this link to reset your password. It expires in 30 minutes:\n\n${resetUrl.toString()}\n\nIf you did not request this, you can ignore this email.`,
    });
  }
}
