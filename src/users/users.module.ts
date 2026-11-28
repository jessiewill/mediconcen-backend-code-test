import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CacheModule } from '../cache/cache.module';
import { UserMapping } from './user-mapping.entity';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserMapping]),
    CacheModule,
  ],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}