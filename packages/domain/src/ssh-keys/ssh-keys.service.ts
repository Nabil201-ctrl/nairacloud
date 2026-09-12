import { Injectable } from '@nestjs/common';
import { AppError, sshFingerprint } from '@nairacloud/common';
import { PrismaService } from '@nairacloud/prisma';

const SSH_RE = /^(ssh-(rsa|ed25519)|ecdsa-sha2-nistp(256|384|521)|sk-ssh-ed25519@openssh\.com)\s+/;

@Injectable()
export class SshKeysService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, name: string, publicKey: string) {
    const trimmed = publicKey.trim();
    if (!SSH_RE.test(trimmed)) {
      throw new AppError('INVALID_SSH_KEY', 'Public key must be OpenSSH format', 400);
    }
    const fingerprint = sshFingerprint(trimmed);
    const existing = await this.prisma.sshKey.findUnique({ where: { fingerprint } });
    if (existing) {
      throw new AppError('SSH_KEY_EXISTS', 'This public key is already registered', 409);
    }
    return this.prisma.sshKey.create({
      data: { userId, name, publicKey: trimmed, fingerprint },
    });
  }

  list(userId: string) {
    return this.prisma.sshKey.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, fingerprint: true, createdAt: true },
    });
  }

  async remove(userId: string, id: string) {
    const key = await this.prisma.sshKey.findFirst({ where: { id, userId } });
    if (!key) throw new AppError('NOT_FOUND', 'SSH key not found', 404);
    const inUse = await this.prisma.instance.count({
      where: { sshKeyId: id, deletedAt: null, status: { notIn: ['DELETED', 'DELETING'] } },
    });
    if (inUse > 0) {
      throw new AppError('SSH_KEY_IN_USE', 'Key is attached to an active instance', 409);
    }
    await this.prisma.sshKey.delete({ where: { id } });
    return { message: 'SSH key deleted' };
  }
}
