Feature: Sizing
  original-size, the zoom-scale modes, fit-to-page and autoresize decide how
  big the pages are. The fixture pages are US Letter: 816 x 1056 CSS px at
  scale 1. Sizes are compared within 2 px, or 3 px for a multiple of the
  container size.

  Scenario: original-size renders the page at its natural size times zoom
    Given the viewer is loaded
    Then the scale is 1
    And the first page is 1 times the natural page width
    And the first page is 1 times the natural page height
    When the viewer is loaded with:
      | zoom | 1.5 |
    Then the scale is 1.5
    And the first page is 1.5 times the natural page width

  Scenario: zoom-scale page-width fits the container width
    Given the viewer is loaded with:
      | originalSize | false      |
      | zoomScale    | page-width |
    Then the first page is as wide as the container

  Scenario: zoom-scale page-width multiplies by zoom
    Given the viewer is loaded with:
      | originalSize | false      |
      | zoomScale    | page-width |
      | zoom         | 2          |
    Then the first page is 2 times as wide as the container

  Scenario: zoom-scale page-height fits the container height
    Given the viewer is loaded with:
      | originalSize | false       |
      | zoomScale    | page-height |
      | width        | 400px       |
      | height       | 900px       |
    Then the first page is as tall as the container
    And the first page is wider than the container

  Scenario: zoom-scale page-fit fits the whole page in both directions
    # narrow, tall container: width is the binding constraint
    Given the viewer is loaded with:
      | originalSize | false    |
      | zoomScale    | page-fit |
      | width        | 400px    |
      | height       | 900px    |
    Then the first page is as wide as the container
    And the first page is no taller than the container
    # wide, short container: height is the binding constraint
    When the viewer is loaded with:
      | originalSize | false    |
      | zoomScale    | page-fit |
      | width        | 900px    |
      | height       | 400px    |
    Then the first page is as tall as the container
    And the first page is no wider than the container

  Scenario: Switching zoom-scale at runtime re-lays out the pages
    Given the viewer is loaded with:
      | originalSize | false      |
      | zoomScale    | page-width |
      | width        | 900px      |
      | height       | 400px      |
    Then the first page is as wide as the container
    When I set zoomScale to page-height and wait for the re-layout
    Then the first page is as tall as the container

  Scenario: fit-to-page shrinks an original-size page wider than the container
    Given the viewer is loaded with:
      | zoom | 2 |
    Then the first page is 2 times the natural page width
    When the viewer is loaded with:
      | zoom      | 2    |
      | fitToPage | true |
    Then the first page is 2 times as wide as the container
    And the first page is narrower than 2 times the natural page width

  Scenario: autoresize=true follows window resizes
    Given the viewer is loaded with:
      | originalSize | false      |
      | zoomScale    | page-width |
      | width        | 100%       |
      | autoresize   | true       |
    Then the first page is as wide as the container
    And I note the layout
    When I resize the window to 700 x 800 and wait for the re-layout
    Then the container is narrower than before
    And the first page is as wide as the container

  Scenario: autoresize=false ignores window resizes
    Given the viewer is loaded with:
      | originalSize | false      |
      | zoomScale    | page-width |
      | width        | 100%       |
      | autoresize   | false      |
    Then the first page is as wide as the container
    And I note the layout
    When I resize the window to 700 x 800
    # resize is debounced by 100ms, then the zoom update by 150ms
    And I wait 600 ms
    Then zoomChange was emitted 1 time
    And the container is narrower than before
    And the first page is as wide as before
