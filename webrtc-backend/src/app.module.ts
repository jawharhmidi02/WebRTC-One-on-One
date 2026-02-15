import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SignalingModule } from './signaling/signaling.module.js';
import { Room } from './rooms/room.entity.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        url: 'postgresql://postgres.hxhmxqedcphzrqotmjbq:EieErvkdSCms8QhF@aws-1-eu-west-1.pooler.supabase.com:5432/postgres',
        entities: [Room],
        synchronize: true,
        ssl: {
          rejectUnauthorized: false,
        },
      }),
    }),
    SignalingModule,
  ],
})
export class AppModule {}
