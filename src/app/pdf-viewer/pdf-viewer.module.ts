import { NgModule } from '@angular/core';

import { PdfViewerComponent } from './pdf-viewer.component';

/**
 * @deprecated `PdfViewerComponent` is standalone: add it to your component's
 * `imports` instead. This module will be removed in a future major version.
 */
@NgModule({
  imports: [PdfViewerComponent],
  exports: [PdfViewerComponent],
})
export class PdfViewerModule {}
