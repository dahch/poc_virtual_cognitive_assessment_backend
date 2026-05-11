import { SpeechClient } from '@google-cloud/speech';
import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class SpeechService {
  private readonly logger = new Logger(SpeechService.name);
  private speechClient: SpeechClient;

  constructor() {
    // Instantiates a client. Expects GOOGLE_APPLICATION_CREDENTIALS to be set.
    if (process.env.GOOGLE_CREDENTIALS) {
      try {
        const credentials = JSON.parse(process.env.GOOGLE_CREDENTIALS);
        this.speechClient = new SpeechClient({ credentials });
        this.logger.log('Google SpeechClient initialized using process.env.GOOGLE_CREDENTIALS');
      } catch (e) {
        this.logger.error('Error parsing GOOGLE_CREDENTIALS. Ensure it is a valid JSON.');
        this.speechClient = new SpeechClient();
      }
    } else {
      // If not, it will use the default behavior (read GOOGLE_APPLICATION_CREDENTIALS path locally)
      this.speechClient = new SpeechClient();
      this.logger.log('Google SpeechClient initialized using GOOGLE_APPLICATION_CREDENTIALS (local)');
    }
  }

  createStream(
    sampleRateHertz: number = 44100,
    languageCode: string = 'en-US',
    onData: (data: any) => void,
    onError: (error: Error) => void,
  ): any {
    this.logger.log(`Creating recognizeStream: ${sampleRateHertz}Hz, ${languageCode}`);
    const recognizeStream = this.speechClient
      .streamingRecognize({
        config: {
          encoding: 'LINEAR16',
          sampleRateHertz,
          languageCode,
        },
        interimResults: true,
      })
      .on('error', (err: any) => {
        this.logger.error(`Google STT Error: ${err.message}`);
        onError(err);
      })
      .on('data', (data: any) => {
        onData(data);
      });

    return recognizeStream;
  }
}
