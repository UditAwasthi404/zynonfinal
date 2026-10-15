import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CloudinaryService } from './cloudinary.service';
import { CloudinarySignDto } from './dto/cloudinary-sign.dto';

@Controller('media')
@UseGuards(JwtAuthGuard)
export class MediaController {
  constructor(private readonly cloudinary: CloudinaryService) {}

  /**
   * Returns a Cloudinary signed upload payload, or `{ provider: "server" }`
   * so clients fall back to multipart `/posts/upload` (S3 / local).
   */
  @Post('cloudinary/sign')
  sign(@CurrentUser() user: AuthUser, @Body() dto: CloudinarySignDto) {
    return this.cloudinary.sign(user.id, dto.purpose);
  }
}
