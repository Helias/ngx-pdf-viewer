Feature: Loading documents
  The viewer loads a PDF from a URL, from bytes or with a password, and
  reports progress, errors and rendering through its outputs.

  Scenario: Loading a PDF from a URL reports progress, init and rendering
    Given the viewer is loaded
    Then after-load-complete reports 3 pages
    And the last on-progress event reports the full size of "multipage.pdf"
    And pages-initialized was emitted 1 time
    And page-rendered was emitted for page 1
    And the viewer has 3 pages
    And the canvas of page 1 is visible and not empty
    And the page reported no errors

  Scenario: Loading a PDF from a Uint8Array
    Given the harness is open without a document
    When I load "fixtures/multipage.pdf" as bytes
    Then after-load-complete reports 3 pages
    And page-rendered is emitted
    And the viewer has 3 pages
    And the text layer shows "alpha marker text"

  Scenario: Changing src replaces the document
    Given the viewer is loaded
    And the recorded events are cleared
    When I switch to the protected document with password "secret"
    Then after-load-complete reports 3 pages
    And page-rendered is emitted

  Scenario: A missing document emits an error
    Given the harness is open with src "fixtures/does-not-exist.pdf"
    Then error 1 is named like "MissingPDFException|ResponseException"
    And after-load-complete was emitted 0 times

  Scenario: A password-protected PDF errors without the password and loads with it
    Given the harness is open with src "fixtures/protected.pdf"
    Then error 1 is a "PasswordException"
    When I switch to the protected document with password "wrong"
    Then error 2 is a "PasswordException"
    And after-load-complete was emitted 0 times
    When I switch to the protected document with password "secret"
    Then after-load-complete reports 3 pages
    And the text layer shows "alpha marker text"

  Scenario: A viewer that starts hidden loads once it is shown
    Given the harness is open with the viewer hidden
    When I wait 500 ms
    Then after-load-complete was emitted 0 times
    When the viewer is shown from outside Angular
    Then after-load-complete reports 3 pages
    And page-rendered is emitted
    And the canvas of page 1 is visible and not empty
    And the page reported no errors
