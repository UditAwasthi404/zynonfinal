import { IsIn } from 'class-validator';

export class CloudinarySignDto {
  @IsIn(['posts', 'stories', 'avatars', 'messages'])
  purpose!: 'posts' | 'stories' | 'avatars' | 'messages';
}
