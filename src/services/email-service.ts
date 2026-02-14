import nodemailer from 'nodemailer';

import { loggerService } from './logger-service';

export class EmailService {
  private getTransporter() {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: false, //process.env.NODE_ENV === 'production',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
      tls: {
        rejectUnauthorized: false,
        minVersion: 'TLSv1.2',
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 10000,
      debug: true,
      logger: true,
    });
  }

  /**
   * @param to Reciever email
   * @param verificationUrl Full url of verification.
   */
  public async sendVerificationEmail(to: string, verificationUrl: string) {
    const message = `Use link to verify email: ${verificationUrl}`;

    try {
      const transporter = this.getTransporter();

      console.log(
        `[SMTP] Sending to ${to} via ${process.env.SMTP_HOST}:${process.env.SMTP_PORT}`
      );

      await transporter.sendMail({
        from: `"Animini" <${process.env.SMTP_USER}>`,
        to: to,
        subject: 'Email verification',
        text: message,
      });

      loggerService.info({ userEmail: to }, `Verification email sent`);
    } catch (error: any) {
      console.error('[SMTP ERROR]:', error.message);

      loggerService.error(
        { error: error.message, userEmail: to },
        'Failed to send verification email'
      );

      throw new Error(`SMTP Failed: ${error.message}`);
    }
  }
}

export const emailService = new EmailService();
