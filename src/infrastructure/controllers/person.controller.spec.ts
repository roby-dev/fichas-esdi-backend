import { Reflector } from '@nestjs/core';
import { PersonController } from './person.controller';
import { IS_PUBLIC } from '../guards/public.decorator';

describe('PersonController — authentication', () => {
  const reflector = new Reflector();
  const handlers: [string, (...args: never[]) => unknown][] = [
    ['create', PersonController.prototype.create],
    ['findOne', PersonController.prototype.findOne],
    ['findAll', PersonController.prototype.findAll],
  ];

  it.each(handlers)('requires authentication on %s', (_name, handler) => {
    const isPublic = reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      handler,
      PersonController,
    ]);

    expect(isPublic).toBeFalsy();
  });
});
