@touch
Feature: Touch pinch-to-zoom
  Two-finger pinches, sent as real touch events, zoom by the ratio of the
  finger distances, within minZoom and maxZoom, keeping the document point
  between the fingers in place. One finger only scrolls.

  Scenario: Spreading two fingers zooms in by the distance ratio
    Given the viewer is loaded
    And the recorded events are cleared
    When I pinch from 100 to 200 px apart and wait for the re-layout
    Then the zoom is about 2
    And the scale is about 2
    # eight touchmoves, throttled: at most one zoomChange per 150 ms, plus the final one
    And zoomChange has emitted at most 3 times
    And the last zoomChange is the zoom
    And the host's zoom is about 2

  Scenario: Pinching two fingers together zooms out
    Given the viewer is loaded with:
      | zoom | 2 |
    When I pinch from 300 to 150 px apart and wait for the re-layout
    Then the scale is about 1

  Scenario: Pinch zoom respects maxZoom and minZoom
    Given the viewer is loaded with:
      | minZoom | 0.75 |
      | maxZoom | 1.5  |
    When I pinch from 100 to 400 px apart and wait for the re-layout
    Then the scale is 1.5
    When I pinch from 400 to 50 px apart and wait for the re-layout
    Then the scale is 0.75

  Scenario: Pinch zoom keeps the document point between the fingers in place
    Given the viewer is loaded with:
      | zoom | 1.5 |
    And I scroll the viewer to 200, 1500
    And the viewer settles
    # the pinch is centred on the 800x600 viewer
    And I note the document point at 400, 300
    When I pinch from 100 to 150 px apart and wait for the re-layout
    Then the scale is about 2.25
    And the noted document point has not moved
    And the viewport is scrolled below 1500 px

  Scenario: A one-finger drag does not zoom
    Given the viewer is loaded
    When I drag one finger 200 px up the viewer
    And I wait 400 ms
    Then the zoom is still exactly 1
    And zoomChange has only ever emitted 1
