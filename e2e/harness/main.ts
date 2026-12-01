import { provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';

import { HarnessComponent } from './harness.component';

bootstrapApplication(HarnessComponent, {
  providers: [provideZonelessChangeDetection()],
}).catch((err) => console.error(err));
