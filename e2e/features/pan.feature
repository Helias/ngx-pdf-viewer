Feature: Pan
  With enablePan the document can be dragged with the mouse.

  Scenario: enablePan drags the document with the mouse
    Given the viewer is loaded with:
      | zoom      | 2    |
      | enablePan | true |
    And I scroll the viewer to 300, 300
    When I drag the document with the mouse by -100, -150
    Then the viewer is scrolled to 400, 450
    And the viewer shows the "grab" cursor

  Scenario: Without enablePan, dragging does not scroll
    Given the viewer is loaded with:
      | zoom | 2 |
    And I scroll the viewer to 300, 300
    When I drag the document with the mouse by -100, -150
    Then the viewer is scrolled to 300, 300
