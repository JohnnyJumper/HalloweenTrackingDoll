import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DollModule } from './sockets/doll.module';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, cache: false }), DollModule],
})
export class AppModule {}
