import { BrowserModule } from '@angular/platform-browser';
import { NgModule } from '@angular/core';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';

import { AppComponent } from './app.component';

@NgModule({
  imports: [BrowserModule, NoopAnimationsModule, AppComponent],
  providers: [],
  bootstrap: [AppComponent]
})
export class AppModule {}
