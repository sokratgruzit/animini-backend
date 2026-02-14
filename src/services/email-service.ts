import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { loggerService } from './logger-service';

const isProd = process.env.NODE_ENV === 'production';
const resend = isProd ? new Resend(process.env.RESEND_API_KEY) : null;

export class EmailService {
  private getTransporter() {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: false,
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
    });
  }

  public async sendVerificationEmail(to: string, verificationUrl: string) {
    const subject = 'Email verification';
    const text = `Use link to verify email: ${verificationUrl}`;

    try {
      if (isProd && resend) {
        console.log(`[Resend] Sending to ${to}`);

        const { error } = await resend.emails.send({
          from: 'Animini <onboarding@animini.space>',
          to: [to],
          subject: subject,
          text: text,
        });

        if (error) throw error;
      } else {
        const transporter = this.getTransporter();
        console.log(`[SMTP] Sending to ${to} via ${process.env.SMTP_HOST}`);

        await transporter.sendMail({
          from: `"Animini" <${process.env.SMTP_USER}>`,
          to: to,
          subject: subject,
          text: text,
        });
      }

      loggerService.info({ userEmail: to }, `Verification email sent`);
    } catch (error: any) {
      console.error(
        `[EMAIL ERROR] [${isProd ? 'Resend' : 'SMTP'}]:`,
        error.message
      );

      loggerService.error(
        { error: error.message, userEmail: to },
        'Failed to send verification email'
      );

      throw new Error(`Email failed: ${error.message}`);
    }
  }
}

export const emailService = new EmailService();
