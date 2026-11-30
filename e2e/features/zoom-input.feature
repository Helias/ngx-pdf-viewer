Feature: Zoom input
  [(zoom)] scales the pages, ignores non-positive values and is clamped by
  minZoom and maxZoom.

  Scenario: zoom scales the pages and emits zoomChange
    Given the viewer is loaded
    When I set zoom to 2 and wait for the re-layout
    Then the scale is 2
    And the first page is exactly 2 times the natural page width
    And zoomChange has emitted 2

  Scenario: A non-positive zoom is ignored
    Given the viewer is loaded with:
      | zoom | 1.5 |
    When I set zoom to 0
    And I set zoom to -1
    And I wait 400 ms
    And the viewer settles
    Then the zoom is 1.5
    And the scale is 1.5

  Scenario: minZoom and maxZoom clamp the zoom input
    Given the viewer is loaded with:
      | minZoom | 0.5 |
      | maxZoom | 2   |
    When I set zoom to 5 and wait for the re-layout
    Then the scale is 2
    And the host's zoom becomes 2
    When I set zoom to 0.1 and wait for the re-layout
    Then the scale is 0.5
    And the host's zoom becomes 0.5
