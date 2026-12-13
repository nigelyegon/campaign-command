import { Module } from '@nestjs/common';
import { TasksModule } from './tasks/tasks.module';
import { FieldReportsModule } from './field-reports/field-reports.module';
import { FieldOperationsMapModule } from './map/field-operations-map.module';

@Module({
  imports: [TasksModule, FieldReportsModule, FieldOperationsMapModule],
})
export class FieldOperationsModule {}