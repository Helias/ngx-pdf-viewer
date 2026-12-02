Feature: Mouse wheel zoom
  Ctrl+wheel (or the plain wheel when isWheelCtrlZoom is false) zooms by 10%
  per 100 px of wheel delta, and a trackpad pinch by e^(-deltaY / 100), within
  minZoom and maxZoom, keeping the document point under the cursor in place.
  The pages rescale at once; zoomChange comes every 150 ms while the wheel
  turns, and once more at the end.

  Scenario: Ctrl+wheel zooms in and out by 10% per notch
    Given the viewer is loaded
    When I zoom in with Ctrl+wheel 1 time and wait for the re-layout
    Then the zoom is 1.1
    And the scale is 1.1
    # [(zoom)] is two-way: the host sees the new value
    And the host's zoom is 1.1
    When I zoom out with Ctrl+wheel 1 time and wait for the re-layout
    Then the zoom is 1
    And the scale is 1

  Scenario: The pages rescale before the wheel gesture ends
    Given the viewer is loaded
    And the recorded events are cleared
    When I zoom in with Ctrl+wheel 1 time
    Then the first page is already about 1.1 times the natural page width
    And zoomChange has not been emitted
    When I wait 400 ms
    Then zoomChange has emitted 1 time

  Scenario: A small Ctrl+wheel delta zooms by less than a notch
    Given the viewer is loaded
    When I turn the Ctrl+wheel by -10 and wait for the re-layout
    Then the zoom is between 1.001 and 1.02
    And the scale is 1.00958

  Scenario: A trackpad pinch zooms like the browser's own pinch
    # Browsers send a pinch as Ctrl+wheel steps of a few px, without the Ctrl
    # key down. Each zooms by e^(-deltaY / 100), not by the wheel's 10% per 100 px.
    Given the viewer is loaded
    When I pinch the trackpad by -2.5 8 times, 16 ms apart, and wait for the re-layout
    # e^0.2; the same 20 px on the wheel would give 1.01924
    Then the zoom is 1.22140
    And the scale is 1.22140
    When I pinch the trackpad by 2.5 8 times, 16 ms apart, and wait for the re-layout
    Then the zoom is 1
    When I zoom in with Ctrl+wheel 1 time and wait for the re-layout
    Then the zoom is 1.1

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

  Scenario: A burst of wheel steps ends with the exact zoom
    Given the viewer is loaded
    And the recorded events are cleared
    When I zoom in with Ctrl+wheel 5 times and wait for the re-layout
    Then the last zoomChange is 1.61051
    And the first zoomChange came at most 1000 ms after the last wheel step
    And the scale is 1.61051

  Scenario: A long wheel gesture reports its zoom while it runs
    Given the viewer is loaded
    And the recorded events are cleared
    When I turn the Ctrl+wheel by -20 20 times, 40 ms apart, and wait for the re-layout
    Then a zoomChange came before the last wheel step
    And zoomChange has emitted at least 3 times
    # throttled to one every 150 ms, not one per wheel step
    And zoomChange has emitted at most 10 times
    And the zoomChange values grow
    And the last zoomChange is the zoom
    And the zoom is 1.46410

  Scenario: The [(zoom)] echo of a wheel zoom causes no second re-layout
    Given the viewer is loaded
    And the recorded events are cleared
    When I zoom in with Ctrl+wheel 1 time and wait for the re-layout
    And I wait 400 ms
    Then zoomChange has emitted 1 time
    And the host's zoom is 1.1

  Scenario: Wheel steps further apart than the debounce re-layout each time
    Given the viewer is loaded
    And the recorded events are cleared
    When I zoom in with Ctrl+wheel 1 time and wait for the re-layout
    And I zoom in with Ctrl+wheel 1 time and wait for the re-layout
    Then the distinct zoomChange values are "1.1, 1.21"

  Scenario: Wheel zoom keeps the document point under the cursor in place
    Given the viewer is loaded with:
      | zoom | 1.5 |
    And I scroll the viewer to 200, 1500
    And the viewer settles
    And I note the document point at 200, 250
    And the current page is 2
    When I zoom in with Ctrl+wheel 3 times at 200, 250 and wait for the re-layout
    Then the scale is 1.9965
    And the noted document point has not moved
    # the viewport did not jump back to the top-left corner or to the page top
    And the viewport is scrolled right of 200 px
    And the viewport is scrolled below 1500 px
    When I zoom out with Ctrl+wheel 2 times at 200, 250 and wait for the re-layout
    Then the noted document point has not moved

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
