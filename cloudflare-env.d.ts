declare namespace Cloudflare {
  interface Env {
    BR_STUN_URL?: string;
    BR_TURN_URL?: string;
    BR_TURN_SECRET?: string;
    BR_TRANSLATOR_KEY?: string;
    BR_TRANSLATOR_REGION?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
