import { EventEmitter } from 'events';

/** Minimal ssh2 double: one connected client whose exec() returns a stream
 *  the test drives event-by-event. */
jest.mock('ssh2', () => {
  const { EventEmitter: EE } = jest.requireActual('events');
  let nextStream: EventEmitter | null = null;

  class FakeClient extends EE {
    connect() {
      setImmediate(() => this.emit('ready'));
    }
    end() {}
    exec(_cmd: string, _opts: unknown, cb: (err: Error | null, stream: EventEmitter) => void) {
      if (!nextStream) throw new Error('test did not queue a stream');
      cb(null, nextStream);
    }
  }

  return {
    Client: FakeClient,
    __setStream: (s: EventEmitter | null) => {
      nextStream = s;
    },
  };
});

const ssh2 = jest.requireMock('ssh2') as { __setStream: (s: EventEmitter | null) => void };

import { SshSession } from './ssh-executor';

function fakeStream(): EventEmitter & {
  stderr: EventEmitter;
  end: () => void;
  close: () => void;
  destroy: () => void;
  write: () => void;
} {
  const stream = new EventEmitter() as any;
  stream.stderr = new EventEmitter();
  stream.end = () => {};
  stream.close = () => {};
  stream.destroy = () => {};
  stream.write = () => {};
  return stream;
}

describe('SshSession.exec', () => {
  it('keeps stdout that lands just after the exit event', async () => {
    const stream = fakeStream();
    ssh2.__setStream(stream);
    const session = new SshSession();
    await session.connect({ host: '192.0.2.10', user: 'root', password: 'x' });

    const result = session.exec('grep MemTotal', 5_000, { enableGroqObserver: false });

    // The server's exit-status can arrive before the final stdout chunk.
    stream.emit('exit', 0);
    setImmediate(() => stream.emit('data', Buffer.from('8131772\n\n__NC_DONE__:0\n')));

    await expect(result).resolves.toEqual({ code: 0, out: '8131772' });
    session.end();
  });

  it('resolves on exit when the channel never closes', async () => {
    const stream = fakeStream();
    ssh2.__setStream(stream);
    const session = new SshSession();
    await session.connect({ host: '192.0.2.10', user: 'root', password: 'x' });

    const result = session.exec('nproc', 5_000, { enableGroqObserver: false });
    stream.emit('exit', 0);

    await expect(result).resolves.toEqual({ code: 0, out: '' });
    session.end();
  });
});
