import type { AppData } from './types'

export const SCHEMA_VERSION = 2
const USER_ID = 'TP089491'

const minutesAgo = (now: Date, m: number) => new Date(now.getTime() - m * 60_000).toISOString()

/**
 * Starting state for the prototype. Lifetime points (1,240) set the Silver tier.
 * The past 500-point tumbler redemption is why the spendable balance is 740.
 */
export function createSeedData(now = new Date()): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    user: {
      id: USER_ID,
      name: 'Michelle Lee',
      email: 'michelle.lee@mail.apu.edu.my',
      role: 'Campus User',
      lifetimePoints: 1240,
      availablePoints: 740,
    },
    rewards: [
      { id: 'RWD-TUMBLER', name: 'APU Eco Tumbler', description: '500 ml insulated stainless steel bottle', category: 'Merchandise', cost: 500, stock: 18, icon: 'tumbler', fulfillment: 'pickup', claimLocation: 'APCycle counter, Block E Ground Floor' },
      { id: 'RWD-TOTE', name: 'Recycled Cotton Tote', description: 'Made from recycled campus banners', category: 'Merchandise', cost: 350, stock: 24, icon: 'tote', fulfillment: 'pickup', claimLocation: 'APCycle counter, Block E Ground Floor' },
      { id: 'RWD-VOUCHER10', name: 'RM10 Cafeteria Voucher', description: 'Valid at all APU cafeterias', category: 'Voucher', cost: 800, stock: 8, icon: 'voucher', fulfillment: 'digital', claimLocation: 'Any APU cafeteria' },
      { id: 'RWD-ORGANIZER', name: 'Bamboo Tech Organizer', description: 'Keeps cables and chargers tidy', category: 'Tech', cost: 1500, stock: 5, icon: 'organizer', fulfillment: 'pickup', claimLocation: 'APCycle counter, Block E Ground Floor' },
    ],
    redemptions: [
      { id: 'RDM-00481', userId: USER_ID, rewardId: 'RWD-TUMBLER', rewardName: 'APU Eco Tumbler', cost: 500, fulfillment: 'pickup', claimLocation: 'APCycle counter, Block E Ground Floor', claimCode: 'RDM-00481', status: 'Claimed', createdAt: '2025-11-02T10:20:00+08:00', claimedAt: '2025-11-03T13:05:00+08:00' },
    ],
    pointsHistory: [
      { id: 'PTS-00124', userId: USER_ID, kind: 'earn', delta: 30, description: 'Reusable laptop', createdAt: '2025-11-12T10:14:00+08:00', referenceId: 'APC-2026-00123' },
      { id: 'PTS-00121', userId: USER_ID, kind: 'earn', delta: 10, description: 'Recyclable battery', createdAt: '2025-11-08T16:40:00+08:00', referenceId: 'APC-2026-00119' },
      { id: 'PTS-00118', userId: USER_ID, kind: 'redeem', delta: -500, description: 'Redeemed APU Eco Tumbler', createdAt: '2025-11-02T10:20:00+08:00', referenceId: 'RDM-00481' },
      { id: 'PTS-00112', userId: USER_ID, kind: 'earn', delta: 20, description: 'Repairable mobile phone', createdAt: '2025-10-29T11:02:00+08:00', referenceId: 'APC-2026-00108' },
    ],
    notifications: [
      { id: 'NTF-00031', userId: USER_ID, type: 'items', severity: 'info', title: 'Your laptop has been assessed as Repairable', body: 'Technician Lim completed the assessment for APC-2026-00123.', createdAt: minutesAgo(now, 12), read: false },
      { id: 'NTF-00030', userId: USER_ID, type: 'items', severity: 'warning', title: 'Your item APC-2026-00119 was Not Accepted', body: 'The battery was swollen and brought without a safety seal. It cannot be returned.', createdAt: minutesAgo(now, 60 * 26), read: false },
      { id: 'NTF-00027', userId: USER_ID, type: 'queue', severity: 'info', title: 'You’re next at Booth A', body: 'Please make your way to the collector counter.', createdAt: minutesAgo(now, 60 * 50), read: true },
      { id: 'NTF-00024', userId: USER_ID, type: 'rewards', severity: 'info', title: 'Reward claimed', body: 'You collected your APU Eco Tumbler (RDM-00481). Enjoy!', createdAt: minutesAgo(now, 60 * 24 * 5), read: true },
    ],
  }
}
