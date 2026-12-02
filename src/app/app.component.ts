/**
 * Created by vadimdez on 21/06/16.
 */
import { JsonPipe } from '@angular/common';
import {
  Component,
  computed,
  signal,
  viewChild,
  WritableSignal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatOption } from '@angular/material/core';
import {
  MatFormField,
  MatHint,
  MatLabel,
} from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatSelect } from '@angular/material/select';
import {
  MatDrawer,
  MatDrawerContainer,
  MatDrawerContent,
} from '@angular/material/sidenav';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { MatToolbar, MatToolbarRow } from '@angular/material/toolbar';
import { MatTooltip } from '@angular/material/tooltip';

import { TestIds } from '../../e2e/test-ids';
import { PdfViewerComponent } from './pdf-viewer/pdf-viewer.component';
import {
  PDFDocumentProxy,
  PDFProgressData,
  PDFSource,
  ZoomScale,
} from './pdf-viewer/typings';

const MOBILE_MAX_WIDTH = 768;

@Component({
  selector: 'pdf-viewer-app',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
  imports: [
    JsonPipe,
    MatButton,
    MatDrawer,
    MatDrawerContainer,
    MatDrawerContent,
    MatFormField,
    MatHint,
    MatIcon,
    MatInput,
    MatLabel,
    MatOption,
    MatSelect,
    MatSlideToggle,
    MatToolbar,
    MatToolbarRow,
    MatTooltip,
    PdfViewerComponent,
  ],
  host: {
    '(window:resize)': 'onResize($event)',
  },
})
export class AppComponent {
  protected readonly ids = TestIds.demo;
  readonly pdfSrc = signal<string | Uint8Array | PDFSource>(
    './assets/pdf-test.pdf'
  );
  private uploadedPdf?: Uint8Array;

  readonly error = signal<any>(null);
  readonly page = signal(1);
  readonly rotation = signal(0);
  readonly zoom = signal(1.0);
  readonly zoomScale = signal<ZoomScale>('page-width');
  readonly originalSize = signal(false);
  readonly pdf = signal<PDFDocumentProxy | undefined>(undefined);
  readonly renderText = signal(true);
  readonly progressData = signal<PDFProgressData | undefined>(undefined);
  readonly isLoaded = signal(false);
  readonly stickToPage = signal(false);
  readonly showAll = signal(true);
  readonly disableStream = signal(false);
  readonly disableRange = signal(false);
  readonly autoresize = signal(true);
  readonly fitToPage = signal(false);
  readonly outline = signal<any[]>([]);
  readonly isOutlineShown = signal(false);
  readonly pdfQuery = signal('');
  readonly mobile = signal(window.screen.width <= MOBILE_MAX_WIDTH);
  readonly minZoom = signal(0.1);
  readonly maxZoom = signal(10);
  readonly enablePan = signal(false);

  readonly progressPercent = computed(() => {
    const progress = this.progressData();
    return progress
      ? Math.round((progress.loaded / progress.total) * 100)
      : 0;
  });

  /** The URL field shows the URL of the current source, if it has one. */
  readonly pdfUrl = computed(() => {
    const src = this.pdfSrc();
    if (typeof src === 'string') {
      return src;
    }
    return src instanceof Uint8Array ? '' : String(src.url ?? '');
  });

  private readonly pdfComponent = viewChild.required(PdfViewerComponent);

  // Load pdf
  loadPdf(): void {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', '/assets/pdf-test.pdf', true);
    xhr.responseType = 'blob';

    xhr.onload = () => {
      console.log(xhr);
      if (xhr.status === 200) {
        const blob = new Blob([xhr.response], { type: 'application/pdf' });
        this.pdfSrc.set(URL.createObjectURL(blob));
      }
    };

    xhr.send();
  }

  /**
   * Set custom path to pdf worker
   */
  setCustomWorkerPath(): void {
    (window as any).pdfWorkerSrc = '/lib/pdfjs-dist/build/pdf.worker.js';
  }

  /** Number inputs report NaN while empty or half typed, keep the last valid value then. */
  setNumber(target: WritableSignal<number>, event: Event): void {
    const value = (event.target as HTMLInputElement).valueAsNumber;
    if (!Number.isNaN(value)) {
      target.set(value);
    }
  }

  incrementPage(amount: number): void {
    this.page.update((page) => page + amount);
  }

  incrementZoom(amount: number): void {
    this.zoom.update((zoom) => zoom + amount);
  }

  rotate(angle: number): void {
    this.rotation.update((rotation) => rotation + angle);
  }

  /**
   * Render PDF preview on selecting file
   */
  onFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];

    if (file && typeof FileReader !== 'undefined') {
      const reader = new FileReader();

      reader.onload = () => {
        this.uploadedPdf = new Uint8Array(reader.result as ArrayBuffer);
        // pdf.js detaches the bytes it is given, so keep the original for a reload with a password.
        this.pdfSrc.set(this.uploadedPdf.slice());
      };

      reader.readAsArrayBuffer(file);
    }
  }

  /**
   * Get pdf information after it's loaded
   * @param pdf pdf document proxy
   */
  afterLoadComplete(pdf: PDFDocumentProxy): void {
    this.pdf.set(pdf);

    this.loadOutline(pdf);
  }

  /**
   * Get outline
   */
  loadOutline(pdf: PDFDocumentProxy): void {
    pdf.getOutline().then((outline: any[] | null) => {
      this.outline.set(outline ?? []);
    });
  }

  /**
   * Handle error callback
   *
   * @param error error message
   */
  onError(error: any): void {
    this.error.set(error);

    if (error.name === 'PasswordException') {
      const password = prompt(
        'This document is password protected. Enter the password:'
      );

      if (password) {
        this.error.set(null);
        this.setPassword(password);
      }
    }
  }

  setPassword(password: string): void {
    const src = this.pdfSrc();
    let newSrc: PDFSource;

    if (typeof src === 'string') {
      newSrc = { url: src };
    } else if (src instanceof Uint8Array) {
      newSrc = { data: (this.uploadedPdf ?? src).slice() };
    } else {
      newSrc = { ...src };
      if (newSrc.data && this.uploadedPdf) {
        newSrc.data = this.uploadedPdf.slice();
      }
    }

    newSrc.password = password;

    this.pdfSrc.set(newSrc);
  }

  /**
   * Pdf loading progress callback
   * @param progressData pdf progress data
   */
  onProgress(progressData: PDFProgressData): void {
    console.log(progressData);
    this.progressData.set(progressData);

    this.isLoaded.set(progressData.loaded >= progressData.total);
    this.error.set(null);
  }

  /**
   * Navigate to destination
   * @param destination pdf navigate to
   */
  navigateTo(destination: any): void {
    this.pdfComponent().pdfLinkService.goToDestination(destination);
  }

  /**
   * Scroll view
   */
  scrollToPage(): void {
    this.pdfComponent().pdfViewer.scrollPageIntoView({
      pageNumber: 3,
    });
  }

  /**
   * Page rendered callback, which is called when a page is rendered (called multiple times)
   *
   * @param e custom event
   */
  pageRendered(e: CustomEvent): void {
    console.log('(page-rendered)', e);
  }

  /**
   * Page initialized callback.
   *
   * @param {CustomEvent} e
   */
  pageInitialized(e: CustomEvent): void {
    console.log('(page-initialized)', e);
  }

  /**
   * Page change callback, which is called when a page is changed (called multiple times)
   *
   * @param e number
   */
  pageChange(e: number): void {
    console.log('(page-change)', e);
  }

  searchQueryChanged(newQuery: string): void {
    const type = newQuery !== this.pdfQuery() ? '' : 'again';
    this.pdfQuery.set(newQuery);

    this.pdfComponent().eventBus.dispatch('find', {
      type,
      query: newQuery,
      highlightAll: true,
      caseSensitive: false,
      phraseSearch: true,
    });
  }

  onResize(event: Event): void {
    this.mobile.set((event.target as Window).innerWidth <= MOBILE_MAX_WIDTH);
  }
}
