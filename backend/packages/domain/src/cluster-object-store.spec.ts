import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { Client } from 'ssh2';
import { ClusterObjectStore } from './cluster-object-store';

jest.mock('ssh2', () => ({ Client: jest.fn() }));

describe('cluster object storage SSH failures', () => {
  function fixture(stream: Readable) {
    const sftp = Object.assign(new EventEmitter(), { createReadStream: jest.fn().mockReturnValue(stream) });
    const connection = Object.assign(new EventEmitter(), {
      connect: jest.fn(() => queueMicrotask(() => connection.emit('ready'))),
      sftp: jest.fn((callback) => callback(null, sftp)),
      end: jest.fn(),
    });
    jest.mocked(Client).mockImplementation(() => connection as unknown as Client);
    const store = new ClusterObjectStore('CLUSTER_ARTIFACT_BUCKET', {
      host: 'guest.example.test', port: 22001, username: 'root', password: 'fixture',
    });
    return { store, sftp, connection };
  }

  it('handles late channel and stream errors after an artifact read returns', async () => {
    const stream = Readable.from([Buffer.from('artifact')]);
    const { store, sftp, connection } = fixture(stream);

    await expect(store.get('artifacts/release.tar.gz')).resolves.toEqual(Buffer.from('artifact'));
    expect(() => stream.emit('error', new Error('No response from server'))).not.toThrow();
    expect(() => sftp.emit('error', new Error('channel closed'))).not.toThrow();
    expect(connection.end).toHaveBeenCalledTimes(1);
  });

  it('rejects a fatal SFTP error promptly and closes the session', async () => {
    const stream = new Readable({ read() {} });
    const { store, sftp, connection } = fixture(stream);
    sftp.createReadStream.mockImplementationOnce(() => {
      queueMicrotask(() => sftp.emit('error', new Error('SFTP session dropped')));
      return stream;
    });

    await expect(store.get('artifacts/release.tar.gz')).rejects.toThrow('SFTP session dropped');
    expect(connection.end).toHaveBeenCalledTimes(1);
    stream.destroy();
  });
});
