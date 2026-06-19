import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CircleAccess } from './circle-access';

@Global()
@Module({ imports: [AuthModule], providers: [CircleAccess], exports: [CircleAccess] })
export class AccessModule {}
