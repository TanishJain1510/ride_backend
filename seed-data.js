const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DATABASE_HOST || 'localhost',
  port: parseInt(process.env.DATABASE_PORT || '5432'),
  database: process.env.DATABASE_NAME || 'gocomet',
  user: process.env.DATABASE_USER || 'postgres',
  password: process.env.DATABASE_PASSWORD || 'postgres',
});

async function seedData() {
  try {
    console.log('Adding test data...');
    const client = await pool.connect();
    
    console.log('Inserting riders...');
    await client.query(`
      INSERT INTO riders (id, name, email, phone, password_hash)
      VALUES 
        ('123e4567-e89b-12d3-a456-426614174000', 'Alice Rider', 'alice@test.com', '+911111111111', 'hash'),
        ('223e4567-e89b-12d3-a456-426614174000', 'Bob Rider', 'bob@test.com', '+912222222222', 'hash'),
        ('323e4567-e89b-12d3-a456-426614174000', 'Carol Rider', 'carol@test.com', '+913333333333', 'hash')
      ON CONFLICT (id) DO NOTHING
    `);
    
    console.log('Inserting drivers...');
    await client.query(`
      INSERT INTO drivers (id, name, email, phone, password_hash, vehicle_type, vehicle_number, status, current_latitude, current_longitude, last_location_update)
      VALUES 
        ('223e4567-e89b-12d3-a456-426614174001', 'John Driver', 'john@driver.com', '+914444444444', 'hash', 'ECONOMY', 'KA01AB1234', 'AVAILABLE', 12.9716, 77.5946, NOW()),
        ('323e4567-e89b-12d3-a456-426614174001', 'Sarah Driver', 'sarah@driver.com', '+915555555555', 'hash', 'PREMIUM', 'KA01CD5678', 'AVAILABLE', 12.9800, 77.6000, NOW()),
        ('423e4567-e89b-12d3-a456-426614174001', 'Mike Driver', 'mike@driver.com', '+916666666666', 'hash', 'LUXURY', 'KA01EF9012', 'AVAILABLE', 12.9650, 77.5900, NOW())
      ON CONFLICT (id) DO NOTHING
    `);
    
    console.log('\n✅ Test data added!\n');
    console.log('Riders:');
    console.log('  - Alice (ID: 123e4567-e89b-12d3-a456-426614174000)');
    console.log('  - Bob   (ID: 223e4567-e89b-12d3-a456-426614174000)');
    console.log('  - Carol (ID: 323e4567-e89b-12d3-a456-426614174000)');
    console.log('\nDrivers:');
    console.log('  - John  (ID: 223e4567-e89b-12d3-a456-426614174001) - ECONOMY');
    console.log('  - Sarah (ID: 323e4567-e89b-12d3-a456-426614174001) - PREMIUM');
    console.log('  - Mike  (ID: 423e4567-e89b-12d3-a456-426614174001) - LUXURY');
    
    client.release();
    await pool.end();
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

seedData();
