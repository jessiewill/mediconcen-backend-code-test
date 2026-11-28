import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ResolveUserDto } from './dto/resolve-user.dto';
import type { ResolveUserResponseDto } from './dto/resolve-user-response.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post('resolve')
  @HttpCode(HttpStatus.OK)
  async resolve(
    @Body() input: ResolveUserDto,
  ): Promise<ResolveUserResponseDto> {
    const userId = await this.usersService.resolve(input.id1, input.id2);

    return { userID: userId };
  }
}
