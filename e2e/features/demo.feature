Feature: Demo app
  The demo app wires the viewer to its controls. Its own sample also has 3
  pages, so the fixture is recognised by its text. The fixtures are served
  under /e2e-fixtures/ because the demo only ships its own sample.

  Background:
    Given the demo app is open

  Scenario: The demo renders the bundled sample PDF
    Then the demo text layer is not empty

  Scenario: The demo loads a PDF typed into the URL field
    When I turn off "Show all pages"
    And I type "/e2e-fixtures/multipage.pdf" into the URL field
    Then the demo shows the fixture document
    And the page count reads "of 3"

  Scenario: The demo previews a PDF picked from disk
    When I turn off "Show all pages"
    And I pick "multipage.pdf" from disk
    Then the demo shows the fixture document
    And the page count reads "of 3"

  Scenario: The demo asks for the password of a protected PDF
    When I turn off "Show all pages"
    And I will answer the password prompt with "secret"
    And I type "/e2e-fixtures/protected.pdf" into the URL field
    Then the demo shows the fixture document

  Scenario: The page buttons move through a single-page view
    When I turn off "Show all pages"
    And I type "/e2e-fixtures/multipage.pdf" into the URL field
    Then the demo shows the fixture document
    When I click "Next"
    Then the page field reads "2"
    And the demo shows page 2
    When I click "Previous"
    Then the page field reads "1"

  Scenario: The zoom buttons and Ctrl+wheel update the zoom field
    # the demo uses page-width, so the page is as wide as the viewport times zoom
    Then the demo page is 1 times as wide as the viewport
    When I click the zoom-in button
    Then the zoom field reads "1.1"
    And the demo page is 1.1 times as wide as the viewport
    When I zoom in with Ctrl+wheel over the demo viewer
    Then the zoom field becomes 1.21
    And the demo page is 1.21 times as wide as the viewport

  Scenario: Search highlights matches
    When I type "/e2e-fixtures/multipage.pdf" into the URL field
    Then the demo shows the fixture document
    When I search the demo for "needle"
    Then the demo highlights 2 matches on page 1
