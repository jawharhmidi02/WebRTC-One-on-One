import { IsNotEmpty, IsString, MaxLength, Matches } from 'class-validator';

export class JoinRoomDto {
  @IsString({ message: 'Room name must be a string' })
  @IsNotEmpty({ message: 'Room name is required' })
  @MaxLength(50, { message: 'Room name must be at most 50 characters' })
  @Matches(/^[a-zA-Z0-9-_]+$/, {
    message:
      'Room name can only contain letters, numbers, hyphens, and underscores',
  })
  roomName: string;
}
