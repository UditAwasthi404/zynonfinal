import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import {
  BloomFilter,
  type BloomSnapshot,
} from '../common/bloom-filter';
import { PrismaService } from '../prisma/prisma.service';

/** Paths / system names that must never be claimed as usernames. */
export const RESERVED_USERNAMES = [
  'login',
  'signup',
  'accounts',
  'api',
  'settings',
  'explore',
  'reels',
  'live',
  'channels',
  'messages',
  'notifications',
  'search',
  'stories',
  'p',
  'posts',
  'insights',
  'notes',
  'admin',
  'support',
  'help',
  'about',
  'zynon',
  'null',
  'undefined',
] as const;

const EXPECTED_CAPACITY = 250_000;
const FALSE_POSITIVE_RATE = 0.01;
/** Rebuild from DB periodically so multi-instance drift stays small. */
const REBUILD_MS = 15 * 60 * 1000;

@Injectable()
export class UsernameBloomService implements OnModuleInit {
  private readonly log = new Logger(UsernameBloomService.name);
  private filter = BloomFilter.create(EXPECTED_CAPACITY, FALSE_POSITIVE_RATE);
  private ready = false;
  private rebuilding: Promise<void> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.rebuild();
  }

  @Interval(REBUILD_MS)
  async scheduledRebuild() {
    await this.rebuild();
  }

  isReady() {
    return this.ready;
  }

  snapshot(): BloomSnapshot {
    return this.filter.snapshot();
  }

  /** Probabilistic: false ⇒ free, true ⇒ maybe taken. */
  mightBeTaken(username: string): boolean {
    const u = username.toLowerCase().trim();
    if (!u) return false;
    if (RESERVED_USERNAMES.includes(u as (typeof RESERVED_USERNAMES)[number])) {
      return true;
    }
    return this.filter.mightContain(u);
  }

  add(username: string) {
    const u = username.toLowerCase().trim();
    if (!u) return;
    this.filter.add(u);
  }

  async rebuild() {
    if (this.rebuilding) return this.rebuilding;
    this.rebuilding = this.doRebuild().finally(() => {
      this.rebuilding = null;
    });
    return this.rebuilding;
  }

  private async doRebuild() {
    const next = BloomFilter.create(EXPECTED_CAPACITY, FALSE_POSITIVE_RATE);
    next.version = this.filter.version + 1;

    for (const reserved of RESERVED_USERNAMES) {
      next.add(reserved);
    }

    let cursor: string | undefined;
    let loaded = 0;
    for (;;) {
      const batch: { id: string; username: string }[] =
        await this.prisma.user.findMany({
          select: { id: true, username: true },
          orderBy: { id: 'asc' },
          take: 2000,
          ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
        });
      if (batch.length === 0) break;
      for (const row of batch) {
        next.add(row.username);
        loaded += 1;
      }
      cursor = batch[batch.length - 1]!.id;
      if (batch.length < 2000) break;
    }

    this.filter = next;
    this.ready = true;
    this.log.log(
      `Username bloom rebuilt · ${loaded} users · m=${next.m} k=${next.k}`,
    );
  }
}
