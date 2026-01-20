import { redisClient } from '../config/redis';

export class CacheService {
  private static pubSubClient = redisClient.duplicate();

  static async get<T>(key: string): Promise<T | null> {
    try {
      const cached = await redisClient.get(key);
      if (!cached) return null;
      return JSON.parse(cached) as T;
    } catch (error) {
      console.error(`Cache get error for key ${key}:`, error);
      return null;
    }
  }

  static async set(key: string, value: any, ttl: number): Promise<void> {
    try {
      await redisClient.setex(key, ttl, JSON.stringify(value));
    } catch (error) {
      console.error(`Cache set error for key ${key}:`, error);
    }
  }

  static async update(key: string, value: any, ttl: number): Promise<void> {
    try {
      await redisClient.setex(key, ttl, JSON.stringify(value));
      
      await this.pubSubClient.publish('cache:update', JSON.stringify({
        key,
        value,
        ttl,
        timestamp: Date.now()
      }));
    } catch (error) {
      console.error(`Cache update error for key ${key}:`, error);
    }
  }

  static async invalidate(key: string): Promise<void> {
    try {
      await redisClient.del(key);
      
      await this.pubSubClient.publish('cache:invalidate', JSON.stringify({
        key,
        timestamp: Date.now()
      }));
    } catch (error) {
      console.error(`Cache invalidate error for key ${key}:`, error);
    }
  }

  static async invalidatePattern(pattern: string): Promise<void> {
    try {
      const keys = await redisClient.keys(pattern);
      if (keys.length > 0) {
        await redisClient.del(...keys);
        
        await this.pubSubClient.publish('cache:invalidate:pattern', JSON.stringify({
          pattern,
          count: keys.length,
          timestamp: Date.now()
        }));
      }
    } catch (error) {
      console.error(`Cache invalidate pattern error for ${pattern}:`, error);
    }
  }

  static async getOrFetch<T>(
    key: string,
    ttl: number,
    fetchFn: () => Promise<T>
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }

    const fresh = await fetchFn();
    await this.set(key, fresh, ttl);
    return fresh;
  }

  static async getOrFetchAndUpdate<T>(
    key: string,
    ttl: number,
    fetchFn: () => Promise<T>
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }

    const fresh = await fetchFn();
    await this.update(key, fresh, ttl);
    return fresh;
  }
}
