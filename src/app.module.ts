import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import {
  TypeOrmModule,
  TypeOrmModuleOptions,
} from '@nestjs/typeorm';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): TypeOrmModuleOptions => {
        const port = Number(
          config.getOrThrow<string>('MYSQL_PORT'),
        );

        if (!Number.isInteger(port) || port < 1 || port > 65535) {
          throw new Error('MYSQL_PORT must be a valid port number');
        }

        return {
          type: 'mysql',
          host: config.getOrThrow<string>('MYSQL_HOST'),
          port,
          username: config.getOrThrow<string>('MYSQL_USER'),
          password: config.getOrThrow<string>('MYSQL_PASSWORD'),
          database: config.getOrThrow<string>('MYSQL_DATABASE'),
          autoLoadEntities: true,
          synchronize: false,
          timezone: 'Z',
        };
      },
    }),
    UsersModule,
  ],
})
export class AppModule {}