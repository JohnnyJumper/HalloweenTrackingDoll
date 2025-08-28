import { Module } from '@nestjs/common';
import { DollGateway } from './doll.gateway';
import { ViewerGateway } from './viewer.gateway';
import { InferenceModule } from 'src/inference/inference.module';

@Module({
  imports: [InferenceModule],
  providers: [DollGateway, ViewerGateway],
})
export class DollModule {}
