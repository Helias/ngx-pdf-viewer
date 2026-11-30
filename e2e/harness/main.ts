import { provideZoneChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';

import { HarnessComponent } from './harness.component';

bootstrapApplication(HarnessComponent, {
  providers: [provideZoneChangeDetection()],
}).catch((err) => console.error(err));
