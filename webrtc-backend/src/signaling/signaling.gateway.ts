import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { validateOrReject } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { Room } from '../rooms/room.entity.js';
import { JoinRoomDto } from './dto/join-room.dto.js';

interface RoomPeers {
  [roomName: string]: Set<string>;
}

@WebSocketGateway({
  cors: {
    origin: 'http://localhost:3000',
    credentials: true,
  },
})
export class SignalingGateway implements OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private roomPeers: RoomPeers = {};
  private socketRoomMap: Map<string, string> = new Map();

  constructor(
    @InjectRepository(Room)
    private readonly roomRepository: Repository<Room>,
  ) {}

  async handleDisconnect(client: Socket) {
    const roomName = this.socketRoomMap.get(client.id);
    if (roomName) {
      this.removeFromRoom(client, roomName);
      client.to(roomName).emit('peer-left', { peerId: client.id });
      this.socketRoomMap.delete(client.id);
    }
  }

  @SubscribeMessage('join-room')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: unknown,
  ) {
    try {
      const dto = plainToInstance(JoinRoomDto, data);
      await validateOrReject(dto, {
        whitelist: true,
        forbidNonWhitelisted: true,
      });

      const { roomName } = dto;

      if (this.roomPeers[roomName]) {
        for (const socketId of this.roomPeers[roomName]) {
          const peerSocket = this.server.sockets.sockets.get(socketId);
          if (!peerSocket || !peerSocket.connected) {
            this.roomPeers[roomName].delete(socketId);
            this.socketRoomMap.delete(socketId);
          }
        }
        if (this.roomPeers[roomName].size === 0) {
          delete this.roomPeers[roomName];
        }
      }

      if (this.roomPeers[roomName] && this.roomPeers[roomName].size >= 2) {
        client.emit('error-message', {
          message: 'Room is full. Maximum 2 participants allowed.',
        });
        return;
      }

      const previousRoom = this.socketRoomMap.get(client.id);
      if (previousRoom) {
        this.removeFromRoom(client, previousRoom);
        client.to(previousRoom).emit('peer-left', { peerId: client.id });
      }

      await this.roomRepository
        .createQueryBuilder()
        .insert()
        .into(Room)
        .values({ name: roomName })
        .orIgnore()
        .execute();

      await client.join(roomName);
      if (!this.roomPeers[roomName]) {
        this.roomPeers[roomName] = new Set();
      }
      this.roomPeers[roomName].add(client.id);
      this.socketRoomMap.set(client.id, roomName);

      client.to(roomName).emit('peer-joined', { peerId: client.id });

      const existingPeers = Array.from(this.roomPeers[roomName]).filter(
        (id) => id !== client.id,
      );
      client.emit('room-joined', {
        roomName,
        peers: existingPeers,
      });
    } catch (errors) {
      const messages = Array.isArray(errors)
        ? errors.flatMap((e: any) =>
            e.constraints ? Object.values(e.constraints) : [String(e)],
          )
        : [String(errors)];
      client.emit('error-message', { message: messages.join(', ') });
    }
  }

  @SubscribeMessage('offer')
  handleOffer(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { targetId: string; sdp: RTCSessionDescriptionInit },
  ) {
    const roomName = this.socketRoomMap.get(client.id);
    if (!roomName || !data.targetId || !data.sdp) {
      client.emit('error-message', { message: 'Invalid offer data' });
      return;
    }

    if (!this.roomPeers[roomName]?.has(data.targetId)) {
      client.emit('error-message', {
        message: 'Target peer is not in your room',
      });
      return;
    }

    this.server.to(data.targetId).emit('offer', {
      senderId: client.id,
      sdp: data.sdp,
    });
  }

  @SubscribeMessage('answer')
  handleAnswer(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { targetId: string; sdp: RTCSessionDescriptionInit },
  ) {
    const roomName = this.socketRoomMap.get(client.id);
    if (!roomName || !data.targetId || !data.sdp) {
      client.emit('error-message', { message: 'Invalid answer data' });
      return;
    }

    if (!this.roomPeers[roomName]?.has(data.targetId)) {
      client.emit('error-message', {
        message: 'Target peer is not in your room',
      });
      return;
    }

    this.server.to(data.targetId).emit('answer', {
      senderId: client.id,
      sdp: data.sdp,
    });
  }

  @SubscribeMessage('ice-candidate')
  handleIceCandidate(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { targetId: string; candidate: RTCIceCandidateInit },
  ) {
    if (!data?.targetId || !data?.candidate) return;

    const roomName = this.socketRoomMap.get(client.id);
    if (!roomName) return;

    if (!this.roomPeers[roomName]?.has(data.targetId)) return;

    this.server.to(data.targetId).emit('ice-candidate', {
      senderId: client.id,
      candidate: data.candidate,
    });
  }

  @SubscribeMessage('leave-room')
  handleLeaveRoom(@ConnectedSocket() client: Socket) {
    const roomName = this.socketRoomMap.get(client.id);
    if (roomName) {
      this.removeFromRoom(client, roomName);
      client.to(roomName).emit('peer-left', { peerId: client.id });
      this.socketRoomMap.delete(client.id);
      client.emit('room-left', { roomName });
    }
  }

  private removeFromRoom(client: Socket, roomName: string) {
    client.leave(roomName);
    if (this.roomPeers[roomName]) {
      this.roomPeers[roomName].delete(client.id);
      if (this.roomPeers[roomName].size === 0) {
        delete this.roomPeers[roomName];
      }
    }
  }
}
