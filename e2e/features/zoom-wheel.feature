Feature: Mouse wheel zoom
  Ctrl+wheel (or the plain wheel when isWheelCtrlZoom is false) zooms by 10%
  per step, debounced, within minZoom and maxZoom, keeping the viewport centred.

  Scenario: Ctrl+wheel zooms in and out by 10% per step
    Given the viewer is loaded
    When I zoom in with Ctrl+wheel 1 time and wait for the re-layout
    Then the zoom is 1.1
    And the scale is 1.1
    # [(zoom)] is two-way: the host sees the new value
    And the host's zoom is 1.1
    When I zoom out with Ctrl+wheel 1 time and wait for the re-layout
    Then the zoom is 0.99
    And the scale is 0.99

  Scenario: The wheel without Ctrl scrolls instead of zooming
    Given the viewer is loaded
    When I turn the mouse wheel by 300 over the viewer
    Then the document scrolls down
    When I wait 300 ms
    Then the zoom is still exactly 1
    And zoomChange has only ever emitted 1

  Scenario: isWheelCtrlZoom=false zooms with the plain wheel
    Given the viewer is loaded with:
      | isWheelCtrlZoom | false |
    And I note the viewport centre
    When I turn the mouse wheel by -100 over the viewer and wait for the re-layout
    Then the zoom is 1.1
    # the wheel did not also scroll the document
    And the viewport centre is vertically where it was

  Scenario: isWheelZoom=false disables wheel zoom
    Given the viewer is loaded with:
      | isWheelZoom | false |
    When I zoom in with Ctrl+wheel 3 times
    And I wait 400 ms
    Then the zoom is still exactly 1
    And zoomChange has only ever emitted 1

  Scenario: Wheel zoom stops at maxZoom and minZoom
    Given the viewer is loaded with:
      | minZoom | 0.8  |
      | maxZoom | 1.25 |
    When I zoom in with Ctrl+wheel 5 times and wait for the re-layout
    Then the scale is 1.25
    When I zoom out with Ctrl+wheel 10 times and wait for the re-layout
    Then the scale is 0.8

  Scenario: A burst of wheel steps is debounced into one re-layout
    Given the viewer is loaded
    And the recorded events are cleared
    When I zoom in with Ctrl+wheel 5 times and wait for the re-layout
    # no intermediate value (1.1, 1.21, ...) was ever applied
    Then every zoomChange is 1.61051
    And the first zoomChange came at least 150 ms after the first wheel step
    And the first zoomChange came at most 1000 ms after the last wheel step
    And the scale is 1.61051

  Scenario: Wheel steps further apart than the debounce re-layout each time
    Given the viewer is loaded
    And the recorded events are cleared
    When I zoom in with Ctrl+wheel 1 time and wait for the re-layout
    And I zoom in with Ctrl+wheel 1 time and wait for the re-layout
    Then the distinct zoomChange values are "1.1, 1.21"

  Scenario: isOptimizeZoom keeps the viewport centred on the same spot
    Given the viewer is loaded with:
      | zoom | 1.5 |
    And I scroll the viewer to 200, 1500
    And the viewer settles
    And I note the viewport centre
    And the current page is 2
    When I zoom in with Ctrl+wheel 3 times and wait for the re-layout
    Then the scale is 1.9965
    And the viewport centre is where it was
    # the viewport did not jump back to the top-left corner or to the page top
    And the viewport is scrolled right of 200 px
    And the viewport is scrolled below 1500 px
    When I zoom out with Ctrl+wheel 2 times and wait for the re-layout
    Then the viewport centre is where it was

  Scenario: Zoom from the input also keeps the viewport centred
    Given the viewer is loaded with:
      | zoom | 1.5 |
    And I scroll the viewer to 200, 1500
    And the viewer settles
    And I note the viewport centre
    When I set zoom to 2.5 and wait for the re-layout
    Then the viewport centre is where it was

  Scenario: With isOptimizeZoom and isWheelZoom off, zoom snaps to the page top
    Given the viewer is loaded with:
      | zoom            | 1.5   |
      | isOptimizeZoom  | false |
      | isWheelZoom     | false |
    And I scroll the viewer to 200, 1500
    And the viewer settles
    When I set zoom to 2.5 and wait for the re-layout
    Then the viewer is scrolled to the top of page 2
