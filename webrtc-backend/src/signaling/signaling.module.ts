import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SignalingGateway } from './signaling.gateway.js';
import { Room } from '../rooms/room.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Room])],
  providers: [SignalingGateway],
})
export class SignalingModule {}
