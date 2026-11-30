Feature: Page navigation
  The page input, scrolling, show-all, the outline and stick-to-page all move
  between pages and keep [(page)] in sync.

  Scenario: The page input scrolls to the page
    Given the viewer is loaded
    When I set page to 2
    Then the current page becomes 2
    And the viewer is scrolled to the top of page 2

  Scenario: An out-of-range page is clamped and emitted through pageChange
    Given the viewer is loaded
    And the recorded events are cleared
    When I set page to 99
    Then pageChange emits 3
    And the host's page is 3
    And the current page is 3

  Scenario: Scrolling the document emits pageChange
    Given the viewer is loaded
    And the recorded events are cleared
    When I scroll to the top of page 3
    Then the last pageChange is 3
    And the host's page becomes 3

  Scenario: show-all=false shows a single page at a time
    Given the viewer is loaded with:
      | showAll | false |
    Then only page 1 is visible
    When I set page to 2
    Then only page 2 is visible

  Scenario: Switching show-all at runtime rebuilds the viewer
    Given the viewer is loaded
    Then 3 pages are visible
    When I set showAll to false
    Then 1 page is visible
    When I set showAll to true
    Then 3 pages are visible

  Scenario: The outline is exposed and its destinations navigate
    Given the viewer is loaded
    Then the outline is:
      | Chapter 1 |             |
      | Chapter 2 | Section 2.1 |
    When the recorded events are cleared
    When I follow the outline item "Chapter 2 > Section 2.1"
    Then the current page becomes 3
    And pageChange emits 3

  Scenario: stick-to-page keeps the selected page after a re-layout
    Given the viewer is loaded with:
      | stickToPage  | true  |
      | originalSize | false |
    When I set page to 2
    Then the current page becomes 2
    When I set zoom to 1.5 and wait for the re-layout
    Then the current page is 2
    And the top of the viewport is inside page 2

  # Known bug: ngOnChanges ignores `page` while `_pdf` is unset, and after
  # loading the viewer starts at the page captured in setupViewer(). The demo
  # hits this when "Next" is clicked during a reload. Remove @fail once fixed.
  @fail
  Scenario: A page set while the document is still loading is applied once it loads
    Given the viewer is loaded with:
      | showAll | false |
    And the recorded events are cleared
    When I switch to the protected document with password "secret"
    And I set page to 2
    And the document finishes loading and rendering
    Then the host's page is 2
    And only page 2 is visible
