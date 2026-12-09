import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { SelfServiceMarkDto } from './self-service-mark.dto';

describe('SelfServiceMarkDto — public endpoint payload', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });
  const validate = (body: unknown) =>
    pipe.transform(body, { type: 'body', metatype: SelfServiceMarkDto });

  it('accepts a document number with an optional document type', async () => {
    await expect(
      validate({ documentType: 'DNI', documentNumber: '12345678' }),
    ).resolves.toMatchObject({ documentNumber: '12345678' });
  });

  it.each([
    ['localDate', { localDate: '2020-01-01' }],
    ['entryTime', { entryTime: '08:05' }],
  ])('rejects a client-supplied %s', async (_field, extra) => {
    await expect(
      validate({ documentNumber: '12345678', ...extra }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
