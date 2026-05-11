import { Injectable, Logger } from '@nestjs/common';
import { setup, createActor, AnyActorRef, assign } from 'xstate';

export interface CognitiveEngineActions {
  sendToClient: (data: any) => void;
  startStream: () => void;
  stopStream: () => void;
}

export interface CognitiveContext {
  targetWords: string[];
  recalledWords: string[];
  wnolWords: string[];
}

@Injectable()
export class StateService {
  private readonly logger = new Logger(StateService.name);

  createSessionMachine(actions: CognitiveEngineActions): AnyActorRef {
    const machine = setup({
      types: {
        context: {} as CognitiveContext,
        events: {} as 
          | { type: 'START' }
          | { type: 'TTS_FINISHED' }
          | { type: 'TRANSCRIPT'; text: string; isFinal: boolean }
          | { type: 'MANUAL_FINISH' }
          | { type: 'CLIENT_DISCONNECTED' }
      },
      actions: {
        sendHablando: () => actions.sendToClient({ 
          event: 'state_changed', 
          state: 'HABLANDO', 
          text: 'I will read a list of words. Try to memorize them.' 
        }),
        sendPreguntarTiempo: () => actions.sendToClient({ 
          event: 'state_changed', 
          state: 'HABLANDO', 
          text: 'Do you need a little more time?' 
        }),
        sendEscuchando: () => actions.sendToClient({
          event: 'state_changed',
          state: 'ESCUCHANDO'
        }),
        sendSesionCompleta: () => actions.sendToClient({
          event: 'state_changed',
          state: 'SESION_COMPLETA'
        }),
        startStream: () => {
          this.logger.log('Action: startStream');
          actions.startStream();
        },
        stopStream: () => {
          this.logger.log('Action: stopStream');
          actions.stopStream();
        },
        evaluateTranscript: assign({
          recalledWords: ({ context, event }) => {
            if (event.type !== 'TRANSCRIPT' || !event.isFinal) return context.recalledWords;
            const text = event.text.toLowerCase().replace(/[.,!?]/g, '');
            const tokens = text.split(/\s+/).filter(t => t.length > 0);
            
            const newRecalled = [...context.recalledWords];
            for (const token of tokens) {
              if (context.targetWords.includes(token) && !newRecalled.includes(token)) {
                newRecalled.push(token);
              }
            }
            return newRecalled;
          },
          wnolWords: ({ context, event }) => {
            if (event.type !== 'TRANSCRIPT' || !event.isFinal) return context.wnolWords;
            const text = event.text.toLowerCase().replace(/[.,!?]/g, '');
            const tokens = text.split(/\s+/).filter(t => t.length > 0);
            
            const newWnol = [...context.wnolWords];
            for (const token of tokens) {
              if (!context.targetWords.includes(token) && !newWnol.includes(token)) {
                newWnol.push(token);
              }
            }
            return newWnol;
          }
        })
      },
      guards: {
        hasValidText: ({ event }) => {
          if (event.type !== 'TRANSCRIPT') return false;
          return event.text.trim().length > 0;
        }
      },
    }).createMachine({
      id: 'cognitiveEngine',
      initial: 'IDLE',
      context: {
        targetWords: ['bible', 'female', 'legend'],
        recalledWords: [],
        wnolWords: [],
      },
      on: {
        CLIENT_DISCONNECTED: { target: '#cognitiveEngine.CONEXION_PERDIDA' }
      },
      states: {
        IDLE: {
          on: {
            START: { target: 'INSTRUCCIONES' }
          }
        },
        INSTRUCCIONES: {
          entry: ['sendHablando'],
          on: {
            TTS_FINISHED: { target: 'ESCUCHANDO' }
          }
        },
        ESCUCHANDO: {
          entry: ['sendEscuchando', 'startStream'],
          exit: ['stopStream'],
          initial: 'activo',
          on: {
            MANUAL_FINISH: { target: 'SESION_COMPLETA' }
          },
          states: {
            activo: {
              on: {
                TRANSCRIPT: {
                  target: 'activo',
                  reenter: true,
                  guard: 'hasValidText',
                  actions: [
                    'evaluateTranscript',
                    ({ context, event }) => {
                      if (event.type === 'TRANSCRIPT' && event.isFinal) {
                        actions.sendToClient({
                          event: 'memory_updated',
                          recalled: context.recalledWords,
                          wnol: context.wnolWords
                        });
                      }
                    }
                  ]
                }
              },
              after: {
                7000: { target: '#cognitiveEngine.PREGUNTAR_TIEMPO' },
              }
            }
          }
        },
        PREGUNTAR_TIEMPO: {
          entry: ['sendPreguntarTiempo'],
          on: {
            TTS_FINISHED: { target: 'ESCUCHANDO' }
          }
        },
        SESION_COMPLETA: {
          entry: ['sendSesionCompleta'],
          type: 'final'
        },
        CONEXION_PERDIDA: {
          type: 'final'
        }
      },
    });

    const actor = createActor(machine);
    actor.start();
    return actor;
  }
}
