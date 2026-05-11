import {
  WebSocketGateway,
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, WebSocket } from 'ws';
import { Logger } from '@nestjs/common';
import { SpeechService } from './speech.service';
import { StateService } from './state.service';
import { AnyActorRef } from 'xstate';

@WebSocketGateway()
export class AudioGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(AudioGateway.name);
  
  private sessions = new Map<WebSocket, { 
    stream?: any; 
    actor?: AnyActorRef;
    sampleRate: number;
    languageCode: string;
  }>();

  constructor(
    private readonly speechService: SpeechService,
    private readonly stateService: StateService,
  ) {}

  handleConnection(client: WebSocket) {
    this.logger.log('Client connected');
    this.sessions.set(client, { sampleRate: 44100, languageCode: 'en-US' });

    client.on('message', (message: any, isBinary: boolean) => {
      const session = this.sessions.get(client);
      if (!session) return;
      
      if (!isBinary) {
        try {
          const data = JSON.parse(message.toString());
          if (data.event === 'start_recognition') {
            this.logger.log(`Starting recognition with config: ${JSON.stringify(data.config)}`);
            if (data.config?.sampleRate) session.sampleRate = data.config.sampleRate;
            if (data.config?.languageCode) session.languageCode = data.config.languageCode;
            
            this.initActor(client);
            session.actor?.send({ type: 'START' });
          } else if (data.event === 'tts_finished') {
             session.actor?.send({ type: 'TTS_FINISHED' });
          } else if (data.event === 'manual_finish') {
             session.actor?.send({ type: 'MANUAL_FINISH' });
          } else if (data.event === 'stop_recognition') {
             this.cleanupSession(client);
          }
        } catch (e) {
          this.logger.error('Failed to parse text message', e);
        }
        return;
      }

      // Binary message (Audio Chunk)
      if (session?.stream) {
        if (message && message.length > 0) {
          session.stream.write(message);
        } else {
          this.logger.warn('Received empty audio buffer, ignoring.');
        }
      }
    });
  }

  handleDisconnect(client: WebSocket) {
    this.logger.log('Client disconnected');
    const session = this.sessions.get(client);
    if (session && session.actor) {
      session.actor.send({ type: 'CLIENT_DISCONNECTED' });
    }
    this.cleanupSession(client);
    this.sessions.delete(client);
  }

  private initActor(client: WebSocket) {
    const session = this.sessions.get(client);
    if (!session) return;

    if (session.actor) {
      session.actor.stop();
    }
    
    this.destroyStream(client);

    session.actor = this.stateService.createSessionMachine({
      sendToClient: (data) => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(JSON.stringify(data));
        }
      },
      startStream: () => {
        this.destroyStream(client); // Guarantee fresh stream
        session.stream = this.speechService.createStream(
          session.sampleRate,
          session.languageCode,
          (data) => {
             const transcript = data.results[0]?.alternatives[0]?.transcript;
             const isFinal = data.results[0]?.isFinal;
             
             if (transcript && client.readyState === WebSocket.OPEN) {
               client.send(JSON.stringify({
                 event: 'transcript',
                 transcript,
                 isFinal,
               }));
               session.actor?.send({ type: 'TRANSCRIPT', text: transcript, isFinal });
             }
          },
          (error) => {
             if (client.readyState === WebSocket.OPEN) {
               client.send(JSON.stringify({ event: 'error', message: error.message }));
             }
          }
        );
      },
      stopStream: () => {
        this.destroyStream(client);
      }
    });
  }

  private destroyStream(client: WebSocket) {
    const session = this.sessions.get(client);
    if (session && session.stream) {
      session.stream.destroy();
      session.stream = undefined;
      this.logger.log('Google STT stream destroyed.');
    }
  }

  private cleanupSession(client: WebSocket) {
    const session = this.sessions.get(client);
    if (session) {
      this.destroyStream(client);
      if (session.actor) {
        session.actor.stop();
        session.actor = undefined;
      }
    }
  }
}
