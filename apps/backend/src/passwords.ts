import { compare, hash } from 'bcryptjs';

const SALT_ROUNDS = 10;

export async function hashPassword(plainTextPassword: string) {
  return hash(plainTextPassword, SALT_ROUNDS);
}

export async function comparePasswords(plainTextPassword: string, hashedPassword: string) {
  return compare(plainTextPassword, hashedPassword);
}
