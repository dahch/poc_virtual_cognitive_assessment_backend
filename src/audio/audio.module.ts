import { Module } from '@nestjs/common';
import { AudioGateway } from './audio.gateway';
import { SpeechService } from './speech.service';
import { StateService } from './state.service';

@Module({
  providers: [AudioGateway, SpeechService, StateService],
})
export class AudioModule {}
