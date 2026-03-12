export interface VideoEconomyConfig {
  BASE_SHARES: {
    AUTHOR: number;
    PLATFORM: number;
    CRITICS: number;
  };
  WAR_MECHANICS: {
    BASE_ATTACK_PERCENT: number;
    MAX_ATTACK_PERCENT: number;
    STOLEN_FUNDS_CRITIC_SHARE: number;
    CRITIC_REP_IMPACT: number;
    AUTHOR_REP_RESISTANCE: number;
  };
  TIERS: Array<{
    id: number;
    threshold: number;
    fee: number;
  }>;
  INITIAL_FUNDS: number;
  REVIEW_CREATION_FEE: number;
  REVIEW_VOTES_TO_EXECUTE: number;
  REVIEW_VOTES_TO_CANCEL: number;
  EXCHANGE_RATE_RUB_PER_COIN: number;
  PAYMENT_CURRENCY: string;
}

export interface ReputationEconomyConfig {
  CRITIC: {
    EXECUTION_SUCCESS_GAIN: number;
    CANCELLATION_PENALTY: number;
  };
  AUTHOR: {
    FUNDING_MILESTONE_STEP: number;
    FUNDING_MILESTONE_GAIN: number;
    POSITIVE_REVIEW_REWARD: number;
    NEGATIVE_REVIEW_PENALTY: number;
    TERMINATION_PENALTY: number;
    MODERATION_PASSED_GAIN: number;
  };
  SOFT_CAP_MODIFIER: number;
  DECAY: {
    INTERVAL_DAYS: number;
    PERCENT: number;
  };
}

export interface BadgeLevel {
  threshold: number;
  depositBonus?: number;
  votePower?: number;
  repMultiplier?: number;
  platformFeeDiscount?: number;
  resistanceBonus?: number;
}

export interface BadgeEconomyConfig {
  PRODUCER: { BRONZE: BadgeLevel; SILVER: BadgeLevel; GOLD: BadgeLevel };
  INQUISITOR: { BRONZE: BadgeLevel; SILVER: BadgeLevel; GOLD: BadgeLevel };
  ADVOCATE: { BRONZE: BadgeLevel; SILVER: BadgeLevel; GOLD: BadgeLevel };
  SHOWRUNNER: { BRONZE: BadgeLevel; SILVER: BadgeLevel; GOLD: BadgeLevel };
  HITMAKER: { BRONZE: BadgeLevel; SILVER: BadgeLevel; GOLD: BadgeLevel };
  LEGEND: { BRONZE: BadgeLevel; SILVER: BadgeLevel; GOLD: BadgeLevel };
  CENSOR: { BRONZE: BadgeLevel; SILVER: BadgeLevel; GOLD: BadgeLevel };
  PATRON: { BRONZE: BadgeLevel; SILVER: BadgeLevel; GOLD: BadgeLevel };
  REAPER: { BRONZE: BadgeLevel; SILVER: BadgeLevel; GOLD: BadgeLevel };
  ARCHITECT: { GENESIS: BadgeLevel };
  BETA_TESTER: { GENESIS: BadgeLevel };
  PIONEER: { GENESIS: BadgeLevel };
  CRITIC_ZERO: { GENESIS: BadgeLevel };
  VANGUARD: { GENESIS: BadgeLevel };
  FOUNDER_VOTE: { GENESIS: BadgeLevel };
}
