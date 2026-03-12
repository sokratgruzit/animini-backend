export const REFRESH_COOKIE_NAME = 'refreshToken';

export const PASSWORD_VALIDATION_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+={}\[\]:;"'<>,.?\/\\|`~-]).{8,}$/;

/**
 * Platform's internal exchange rate: RUB per 1 Coin
 */
export const EXCHANGE_RATE_RUB_PER_COIN = 1;

/**
 * Currency code required by the payment provider (YooKassa)
 */
export const PAYMENT_CURRENCY = 'RUB';

export const VIDEO_ECONOMY = {
  /**
   * Final distribution shares when a video is released
   */
  BASE_SHARES: {
    AUTHOR: 0.7,
    PLATFORM: 0.2,
    CRITICS: 0.1,
  },

  /**
   * Real-time War Mechanics logic
   */
  WAR_MECHANICS: {
    BASE_ATTACK_PERCENT: 0.05, // 5% basic theft
    MAX_ATTACK_PERCENT: 0.2, // 20% hard cap to protect author from "naked butt"
    STOLEN_FUNDS_CRITIC_SHARE: 0.5, // 50% of stolen goes to critic balance, rest to platform

    // Impact multipliers
    CRITIC_REP_IMPACT: 0.001, // +0.1% attack power per 1 reputation point
    AUTHOR_REP_RESISTANCE: 0.0005, // -0.05% attack resistance per 1 reputation point
  },

  /**
   * Global thresholds and fees
   */
  TIERS: [
    { id: 0, threshold: 10000, fee: 500 },
    { id: 1, threshold: 30000, fee: 1500 },
    { id: 2, threshold: 50000, fee: 2500 },
  ],
  INITIAL_FUNDS: 0,
  REVIEW_CREATION_FEE: 200,
  REVIEW_VOTES_TO_EXECUTE: 50,
  REVIEW_VOTES_TO_CANCEL: 30,
};

export const REPUTATION_ECONOMY = {
  CRITIC: {
    EXECUTION_SUCCESS_GAIN: 2,
    CANCELLATION_PENALTY: 5,
  },
  AUTHOR: {
    FUNDING_MILESTONE_STEP: 100,
    FUNDING_MILESTONE_GAIN: 1,
    POSITIVE_REVIEW_REWARD: 3,
    NEGATIVE_REVIEW_PENALTY: 2,
    TERMINATION_PENALTY: 100,
    MODERATION_PASSED_GAIN: 10,
  },
  SOFT_CAP_MODIFIER: 0.05,
  DECAY: {
    INTERVAL_DAYS: 3,
    PERCENT: 0.01,
  },
};

export const BADGE_ECONOMY = {
  PRODUCER: {
    BRONZE: { threshold: 1000, depositBonus: 0.01 },
    SILVER: { threshold: 5000, depositBonus: 0.03 },
    GOLD: { threshold: 20000, depositBonus: 0.07 },
  },
  INQUISITOR: {
    BRONZE: { threshold: 10, votePower: 1.02 },
    SILVER: { threshold: 50, votePower: 1.05 },
    GOLD: { threshold: 200, votePower: 1.1 },
  },
  ADVOCATE: {
    BRONZE: { threshold: 10, votePower: 1.02 },
    SILVER: { threshold: 50, votePower: 1.05 },
    GOLD: { threshold: 200, votePower: 1.1 },
  },
  SHOWRUNNER: {
    BRONZE: { threshold: 5, repMultiplier: 1.02 },
    SILVER: { threshold: 20, repMultiplier: 1.05 },
    GOLD: { threshold: 50, repMultiplier: 1.1 },
  },
  HITMAKER: {
    BRONZE: { threshold: 10000, platformFeeDiscount: 0.01 },
    SILVER: { threshold: 100000, platformFeeDiscount: 0.03 },
    GOLD: { threshold: 500000, platformFeeDiscount: 0.05 },
  },
  LEGEND: {
    BRONZE: { threshold: 10, resistanceBonus: 0.02 },
    SILVER: { threshold: 50, resistanceBonus: 0.05 },
    GOLD: { threshold: 150, resistanceBonus: 0.1 },
  },
  CENSOR: {
    BRONZE: { threshold: 5, votePower: 1.02 },
    SILVER: { threshold: 25, votePower: 1.05 },
    GOLD: { threshold: 100, votePower: 1.1 },
  },
  PATRON: {
    BRONZE: { threshold: 10, repMultiplier: 1.02 },
    SILVER: { threshold: 50, repMultiplier: 1.05 },
    GOLD: { threshold: 200, repMultiplier: 1.1 },
  },
  REAPER: {
    BRONZE: { threshold: 3, resistanceBonus: 0.02 },
    SILVER: { threshold: 15, resistanceBonus: 0.05 },
    GOLD: { threshold: 50, resistanceBonus: 0.1 },
  },
  ARCHITECT: {
    GENESIS: { threshold: 1, resistanceBonus: 0.05 },
  },
  BETA_TESTER: {
    GENESIS: { threshold: 1, depositBonus: 0.05 },
  },
  PIONEER: {
    GENESIS: { threshold: 1, repMultiplier: 1.05 },
  },
  CRITIC_ZERO: {
    GENESIS: { threshold: 1, votePower: 1.05 },
  },
  VANGUARD: {
    GENESIS: { threshold: 1, platformFeeDiscount: 0.05 },
  },
  FOUNDER_VOTE: {
    GENESIS: { threshold: 1, votePower: 1.03 },
  },
};
