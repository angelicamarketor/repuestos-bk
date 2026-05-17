import { Injectable, Logger } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'

@Injectable()
export class EventBus {
  private readonly logger = new Logger(EventBus.name)

  constructor(private readonly emitter: EventEmitter2) {}

  emit(event: string, payload: unknown): void {
    this.logger.log(`Event emitted: ${event}`)
    this.emitter.emit(event, payload)
  }

  on(event: string, listener: (...args: unknown[]) => void): void {
    this.emitter.on(event, listener)
  }
}
