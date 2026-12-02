import { Injectable } from '@nestjs/common';

@Injectable()
export class EnvService {
  get(name: string): string | undefined {
    return process.env[name];
  }

  getRequired(name: string): string {
    return getRequiredEnv(name);
  }

  getNumber(name: string, fallback: number): number {
    return getEnvNumber(name, fallback);
  }

  getBoolean(name: string, fallback: boolean): boolean {
    const raw = this.get(name);
    if (raw === undefined || raw.trim() === '') return fallback;
    if (raw.toLowerCase() === 'true') return true;
    if (raw.toLowerCase() === 'false') return false;
    throw new Error(`${name} must be "true" or "false"`);
  }
}

export function getRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export function getEnvNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;

  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`${name} must be a valid number`);
  return value;
}
