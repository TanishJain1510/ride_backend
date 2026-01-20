import Redis from 'ioredis';
import dotenv from 'dotenv';

dotenv.config();

const redisConfig = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD || undefined,
  retryStrategy: (times: number) => {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: false,
};

export const redisClient = new Redis(redisConfig);

redisClient.on('connect', () => {
  console.log('Redis client connected');
});

redisClient.on('error', (err) => {
  console.error('Redis client error:', err);
});

redisClient.on('ready', () => {
  console.log('Redis client ready');
});

export const CACHE_TTL = {
  DRIVER_LOCATION: 10,
  RIDE_STATUS: 60,
  SURGE_PRICING: 30,
  AVAILABLE_DRIVERS: 5,
};

export const CACHE_KEYS = {
  DRIVER_LOCATION: (driverId: string) => `driver:location:${driverId}`,
  DRIVER_STATUS: (driverId: string) => `driver:status:${driverId}`,
  RIDE: (rideId: string) => `ride:${rideId}`,
  AVAILABLE_DRIVERS: (lat: number, lng: number, tier: string) => 
    `drivers:available:${lat.toFixed(2)}:${lng.toFixed(2)}:${tier}`,
  SURGE_AREA: (areaId: string) => `surge:area:${areaId}`,
  IDEMPOTENCY: (key: string) => `idempotency:${key}`,
};

const subscriber = redisClient.duplicate();

subscriber.subscribe('cache:invalidate', 'cache:update', 'cache:invalidate:pattern', (err) => {
  if (err) {
    console.error('Failed to subscribe to cache channels:', err);
  } else {
    console.log('Subscribed to cache invalidation channels');
  }
});

subscriber.on('message', async (channel, message) => {
  try {
    const data = JSON.parse(message);
    
    switch (channel) {
      case 'cache:invalidate':
        await redisClient.del(data.key);
        console.log(`Cache invalidated: ${data.key}`);
        break;
        
      case 'cache:update':
        await redisClient.setex(data.key, data.ttl, JSON.stringify(data.value));
        console.log(`Cache updated: ${data.key}`);
        break;
        
      case 'cache:invalidate:pattern':
        const keys = await redisClient.keys(data.pattern);
        if (keys.length > 0) {
          await redisClient.del(...keys);
          console.log(`Cache pattern invalidated: ${data.pattern} (${keys.length} keys)`);
        }
        break;
    }
  } catch (error) {
    console.error('Error processing cache message:', error);
  }
});

export { subscriber };
