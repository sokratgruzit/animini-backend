export const REFRESH_COOKIE_NAME = 'refreshToken';

export const PASSWORD_VALIDATION_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+={}\[\]:;"'<>,.?\/\\|`~-]).{8,}$/;

/**
 * Platform's internal exchange rate: RUB per 1 Coin
 */
export const EXCHANGE_RATE_RUB_PER_COIN = 10;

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
  DEFAULT_VIDEO_THRESHOLD: 1000,
  INITIAL_FUNDS: 0,
  REVIEW_CREATION_FEE: 200,
  REVIEW_VOTES_TO_EXECUTE: 50,
  REVIEW_VOTES_TO_CANCEL: 30,
  CREATION_FEE: 500, // Fee for author to create a series
};

export const REPUTATION_ECONOMY = {
  CRITIC: {
    EXECUTION_SUCCESS_GAIN: 2, // Rep gain for successful attack/boost
    CANCELLATION_PENALTY: 5, // Rep loss if review is deleted by community
  },
  AUTHOR: {
    FUNDING_MILESTONE_STEP: 100, // Every 100 coins collected
    FUNDING_MILESTONE_GAIN: 1, // Rep gain per step reached
    POSITIVE_REVIEW_REWARD: 3, // Rep gain from a confirmed positive review
    NEGATIVE_REVIEW_PENALTY: 2, // Rep loss from a confirmed negative review

    // --- ADMIN PROTOCOL ALIGNMENT ---
    TERMINATION_PENALTY: 100, // Matches AdminService expectation
    MODERATION_PASSED_GAIN: 10, // Matches AdminService expectation
  },
  /**
   * Growth control: Higher reputation = slower further growth
   * Formula: gain / (1 + current_reputation * SOFT_CAP_MODIFIER)
   */
  SOFT_CAP_MODIFIER: 0.05,
  /**
   * Inactivity decay logic
   */
  DECAY: {
    INTERVAL_DAYS: 3,
    PERCENT: 0.01, // -1% of current reputation
  },
};
