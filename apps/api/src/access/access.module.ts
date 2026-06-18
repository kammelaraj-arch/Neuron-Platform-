import { Global, Module } from '@nestjs/common';
import { CircleAccess } from './circle-access';

@Global()
@Module({ providers: [CircleAccess], exports: [CircleAccess] })
export class AccessModule {}
